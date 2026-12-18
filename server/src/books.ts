// Books: reports and studies, each one volume revised one chapter at a time as editions. A correction is a
// new edition of the book it corrects, never a book of its own.
import { type Env, indexSemantic, indexText, json, type Lane, logEvent, need, nextId, refuse } from "./core";
import { attachedTo, missingMedia } from "./media";
import { mediaLine } from "./media-find";
import type { BookData } from "./records";
import { chunks, embeds, footnotes, splitChapters, today } from "./text";

const KINDS = new Set(["study", "brief", "decision"]);

export interface BookRow {
	id: string;
	kind: string;
	title: string;
	edition: number;
	lane: string;
	family: string;
	date: string;
	inquiry: string | null;
	data: string;
	folded_into: string | null;
	part_of: string | null;
	position: number | null;
}

/** The parts of a book in order, each a book of its own with its own editions. */
export async function partsOf(env: Env, id: string): Promise<BookRow[]> {
	return (await env.DB.prepare("SELECT * FROM books WHERE part_of = ? AND folded_into IS NULL ORDER BY position, id").bind(id).all<BookRow>()).results;
}

export async function getBook(env: Env, id: string): Promise<BookRow | null> {
	return env.DB.prepare("SELECT * FROM books WHERE id = ?").bind(id).first<BookRow>();
}

export async function bookText(env: Env, id: string, edition: number): Promise<string> {
	const row = await env.DB.prepare("SELECT text FROM book_text WHERE book_id = ? AND edition = ?").bind(id, edition).first<{ text: string }>();
	if (!row) return refuse(`${id} has no edition ${edition}`);
	return row.text;
}

/** Which stored book holds a chapter: in a book in parts, one asked for as "Part title / Chapter", or by a heading only a part has. */
async function holderOf(env: Env, book: BookRow, parts: BookRow[], chapter: string, edition = book.edition): Promise<{ book: BookRow; chapter: string }> {
	const slash = chapter.indexOf(" / ");
	const named = slash > 0 ? parts.find((p) => p.title === chapter.slice(0, slash) || p.id === chapter.slice(0, slash)) : undefined;
	if (named) return { book: named, chapter: chapter.slice(slash + 3) };
	if (parts.length && !splitChapters(await bookText(env, book.id, edition)).has(chapter)) {
		for (const part of parts) if (splitChapters(await bookText(env, part.id, part.edition)).has(chapter)) return { book: part, chapter };
	}
	return { book, chapter };
}

/** A chapter that exists now, in the stored book that holds it. */
export async function chapterAt(env: Env, id: string, chapter: string): Promise<{ book: BookRow; chapter: string }> {
	const book = await getBook(env, id);
	if (!book) return refuse(`no book ${id}`);
	if (book.folded_into) refuse(`${book.id} was folded into ${book.folded_into}; use that book`);
	if (!chapter) refuse("name the chapter, by its heading");
	const holder = await holderOf(env, book, await partsOf(env, id), chapter);
	const chapters = splitChapters(await bookText(env, holder.book.id, holder.book.edition));
	if (!chapters.has(holder.chapter)) refuse(`${holder.book.id} has no chapter "${holder.chapter}". Its chapters are: ${[...chapters.keys()].join(", ")}`);
	return holder;
}

async function refuseMissingMedia(env: Env, text: string): Promise<void> {
	const missing = await missingMedia(env, embeds(text));
	if (missing.length) refuse(`the text places media that does not exist: ${missing.join(" ")}. Add the file first with media, action upload`);
}

async function missingFacts(env: Env, ids: string[]): Promise<string[]> {
	const known = new Set<string>();
	for (const part of chunks(ids)) {
		const rows = await env.DB.prepare(`SELECT id FROM facts WHERE id IN (${part.map(() => "?").join(",")})`)
			.bind(...part)
			.all<{ id: string }>();
		for (const row of rows.results) known.add(row.id);
	}
	return ids.filter((id) => !known.has(id)).sort();
}

export async function indexBook(
	env: Env,
	ctx: ExecutionContext | undefined,
	book: { id: string; title: string; kind: string },
	text: string,
	only?: string,
): Promise<void> {
	const chapters = splitChapters(text);
	for (const [name, body] of chapters) {
		if (only && name !== only) continue;
		await indexText(env, "book", book.id, name, `${book.title}: ${name}`, body);
	}
	indexSemantic(env, ctx, `book-${book.id}.md`, `# ${book.title}\n\nBook ${book.id} (${book.kind}).\n\n${text}`);
}

export interface NewBookArgs {
	kind: string;
	title: string;
	text: string;
	inquiry?: string;
	corrects?: string;
}

/** Titles that announce a correction to another book, which belongs in that book as a new edition. */
const CORRECTION_TITLE = /^(?:(?:final|second|third|further|more)\s+)?corrections?\b|^answering\b.*\breview\b|^(?:errata|erratum)\b/i;

export async function fileBook(env: Env, lane: Lane, args: NewBookArgs, ctx?: ExecutionContext): Promise<string> {
	need(lane, "researcher", "owner");
	if (args.kind === "report") {
		refuse(
			"there are no new reports. Put what you learned into the book on the topic, chapter by chapter with what:'chapter' and a note on each revision; if the library has no book on the topic, file one as a study. The account of the sitting (what you did, what you did not find, the leads left) goes in a note on the inquiry: what:'note', on:'I0001'",
		);
	}
	if (!KINDS.has(args.kind) || !args.title) refuse(`a new book needs kind (one of ${[...KINDS].join(", ")}) and title`);
	const text = args.text ?? "";
	const missing = await missingFacts(env, [...footnotes(text)]);
	if (missing.length) refuse(`footnotes cite facts that do not exist: ${missing.join(" ")}`);
	await refuseMissingMedia(env, text);
	const chapters = splitChapters(text);
	if (!chapters.has("Abstract")) refuse("a book needs an abstract: a chapter headed '## Abstract'");
	const statements = chapters
		.get("Abstract")!
		.split("\n")
		.filter((line) => line.trim());
	if (statements.length > 12) refuse(`the abstract has ${statements.length} lines; the limit is twelve statements`);
	if (args.corrects) {
		refuse(
			`a correction is not a new book. Revise ${args.corrects} chapter by chapter with what:'chapter' and a note saying what changed; the old edition is kept`,
		);
	}
	if (CORRECTION_TITLE.test(args.title)) {
		refuse(
			"this title announces a correction. A correction is not a new book: revise the book it corrects with what:'chapter' and a note saying what changed; the old edition is kept",
		);
	}

	const id = await nextId(env, "B");
	const data: Record<string, unknown> = {};
	await env.DB.batch([
		env.DB.prepare("INSERT INTO books (id, kind, title, edition, lane, family, date, inquiry, data) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)").bind(
			id,
			args.kind,
			args.title,
			lane.name,
			lane.family,
			today(),
			args.inquiry ?? null,
			JSON.stringify(data),
		),
		env.DB.prepare("INSERT INTO book_text (book_id, edition, text, lane, date, note) VALUES (?, 1, ?, ?, ?, 'filed')").bind(id, text, lane.name, today()),
	]);
	await indexBook(env, ctx, { id, title: args.title, kind: args.kind }, text);
	await logEvent(env, lane, "book", id, { kind: args.kind });
	const proposed = await countProposed(env, text);
	return (
		`${id} filed (${args.kind}, edition 1)` +
		(proposed ? `. ${proposed} of the facts it cites are still proposed; have a fresh reviewer agent review them before you finish.` : "")
	);
}

async function countProposed(env: Env, text: string): Promise<number> {
	let count = 0;
	for (const part of chunks([...footnotes(text)])) {
		const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM facts WHERE status = 'proposed' AND id IN (${part.map(() => "?").join(",")})`)
			.bind(...part)
			.first<{ n: number }>();
		count += row?.n ?? 0;
	}
	return count;
}

export interface ReviseArgs {
	book: string;
	chapter: string;
	text: string;
	base_edition: number;
	dropped_reason?: string;
	new_chapter?: boolean;
	note?: string;
	/** Place the chapter after this one ("" for first). Without text, an existing chapter is moved unchanged. */
	after?: string;
	/** Take the chapter out of the book; its footnotes need dropped_reason. */
	remove?: boolean;
}

export async function reviseBook(env: Env, lane: Lane, args: ReviseArgs, ctx?: ExecutionContext): Promise<string> {
	need(lane, "researcher", "owner");
	const book = await getBook(env, args.book);
	if (!book) return refuse(`no book ${args.book}`);
	if (book.folded_into) refuse(`${book.id} was folded into ${book.folded_into}; revise that book`);
	if (!args.chapter || args.base_edition === undefined) refuse("a revision names one chapter and the base_edition it was written against");
	if (args.base_edition !== book.edition) {
		refuse(`${book.id} is at edition ${book.edition}, not ${args.base_edition}. Read the current edition and start again`);
	}
	const missing = await missingFacts(env, [...footnotes(args.text)]);
	if (missing.length) refuse(`footnotes cite facts that do not exist: ${missing.join(" ")}`);
	await refuseMissingMedia(env, args.text);

	const current = await bookText(env, book.id, book.edition);
	const chapters = splitChapters(current);
	const exists = chapters.has(args.chapter);
	if ((args.remove || (args.after !== undefined && !args.text?.trim())) && !exists)
		refuse(`${book.id} has no chapter "${args.chapter}" to ${args.remove ? "remove" : "move"}`);
	if (args.after && !chapters.has(args.after))
		refuse(`${book.id} has no chapter "${args.after}" to place it after. Its chapters are: ${[...chapters.keys()].join(", ")}`);
	if (args.remove && args.chapter === "Abstract") refuse("every book keeps its abstract");
	// Moving a chapter without new text keeps its text; removing it keeps nothing.
	const given = args.remove ? "" : args.text?.trim() ? args.text : exists && args.after !== undefined ? chapters.get(args.chapter)! : (args.text ?? "");

	// The chapter text may repeat its own heading; the library keeps one.
	let lines = given.trim().split("\n");
	if (lines[0]?.startsWith("## ")) lines = lines.slice(1);
	const body = lines.join("\n").trim();
	if (/^## /m.test(body)) refuse("a revision is one chapter; this text contains other '## ' headings");
	if (!body && !args.remove) refuse("a revision needs the chapter's text");
	if (!exists && !args.new_chapter) {
		refuse(
			`${book.id} has no chapter "${args.chapter}". Its chapters are: ${[...chapters.keys()].join(", ")}. If the book's form lists this chapter, add it with new_chapter`,
		);
	}
	if (args.chapter === "Abstract" && body.split("\n").filter((l) => l.trim()).length > 12) refuse("the abstract's limit is twelve statements");
	const lost = (idsIn: (text: string) => Set<string>): string[] =>
		exists ? [...idsIn(chapters.get(args.chapter)!)].filter((id) => !idsIn(body).has(id)).sort() : [];
	const facts = lost(footnotes);
	const pictures = lost(embeds);
	const dropped = [...facts, ...pictures];
	if (dropped.length && !args.dropped_reason) {
		const named = [facts.length ? `footnotes ${facts.join(" ")}` : "", pictures.length ? `the media ${pictures.join(" ")}` : ""].filter(Boolean).join(" and ");
		refuse(`this revision drops ${named}. Give dropped_reason, or keep them`);
	}

	// Rebuild the book from its preamble and chapters, replacing, moving, removing or appending the one revised.
	const preamble = current.split(/^## /m)[0] ?? "";
	const order = [...chapters.keys()].filter((name) => name !== args.chapter || (args.after === undefined && !args.remove));
	if (!args.remove && (args.after !== undefined || !exists)) {
		const at = args.after === undefined ? order.length : args.after === "" ? 0 : order.indexOf(args.after) + 1;
		order.splice(at, 0, args.chapter);
	}
	const parts = order.map((name) => `## ${name}\n\n${name === args.chapter ? body : chapters.get(name)!.trim()}\n`);
	const next = (preamble.trim() ? `${preamble.trim()}\n\n` : "") + parts.join("\n");

	const edition = book.edition + 1;
	const data = json<BookData>(book.data, {});
	data.revisions = [
		...(data.revisions ?? []),
		{ edition, chapter: args.chapter, lane: lane.name, date: today(), dropped, reason: args.dropped_reason, note: args.note },
	];
	if (data.needs_revision) {
		delete data.needs_revision[args.chapter];
		if (!Object.keys(data.needs_revision).length) delete data.needs_revision;
	}
	// The body and catalogue head advance together. A simultaneous review also changes data.
	const [, updated] = await env.DB.batch([
		env.DB.prepare("INSERT INTO book_text (book_id,edition,text,lane,date,note) SELECT id,?,?,?,?,? FROM books WHERE id=? AND edition=? AND data=?").bind(
			edition,
			next,
			lane.name,
			today(),
			`chapter "${args.chapter}" ${args.remove ? "removed" : !exists ? "added" : args.text?.trim() ? "revised" : "moved"}`,
			book.id,
			book.edition,
			book.data,
		),
		env.DB.prepare("UPDATE books SET edition=?,data=? WHERE id=? AND edition=? AND data=?").bind(
			edition,
			JSON.stringify(data),
			book.id,
			book.edition,
			book.data,
		),
	]);
	if (!updated!.meta.changes) refuse(`${book.id} changed during revision. Read the current edition and retry`);
	await indexBook(env, ctx, book, next, args.chapter);
	await logEvent(env, lane, "revise", book.id, { edition, chapter: args.chapter, dropped, note: args.note });
	const detached = args.remove
		? (await env.DB.prepare("DELETE FROM attachments WHERE book = ? AND chapter = ? RETURNING media").bind(book.id, args.chapter).all<{ media: string }>())
				.results
		: [];
	const loose = detached.length ? `; ${detached.map((row) => row.media).join(" ")} stood under it and can be attached to another chapter` : "";
	return `${book.id} is now at edition ${edition}; chapter "${args.chapter}" ${args.remove ? "removed" : !exists ? "added" : args.text?.trim() ? "revised" : "moved"}${loose}`;
}

type BookVerdict = { result: string; edition: number; lane: string; date: string; note?: string };

export function verdictAtEdition(data: { results?: BookVerdict[]; result?: BookVerdict }, edition: number) {
	return (data.results ?? (data.result ? [data.result] : [])).filter((review) => review.edition <= edition).at(-1);
}

export async function readBook(
	env: Env,
	id: string,
	opts: { edition?: number; chapter?: string; abstract?: boolean; review_notes?: boolean },
): Promise<string> {
	const book = await getBook(env, id);
	if (!book) return refuse(`no book ${id}`);
	const parts = await partsOf(env, book.id);
	if (opts.chapter && parts.length) {
		const holder = await holderOf(env, book, parts, opts.chapter, opts.edition);
		if (holder.book.id !== book.id) return readBook(env, holder.book.id, { ...opts, edition: undefined, chapter: holder.chapter });
	}
	const data = json<BookData>(book.data, {});
	const edition = opts.edition ?? book.edition;
	const text = await bookText(env, id, edition);
	const chapters = splitChapters(text);
	const head = [
		`${book.id}  ${book.title}`,
		...(book.part_of
			? [
					`part ${book.position ?? "?"} of ${book.part_of}, ${(await getBook(env, book.part_of))?.title ?? ""}: revise this part's chapters here, against this part's edition`,
				]
			: []),
		`${book.kind}, edition ${edition}${edition !== book.edition ? ` (current is ${book.edition})` : ""}; by ${book.lane} (${book.family}), ${book.date}${book.inquiry ? `; inquiry ${book.inquiry}` : ""}`,
	];
	if (book.folded_into) head.push(`FOLDED INTO ${book.folded_into}: this correction's substance is in that book's later editions; read ${book.folded_into}`);
	if (data.corrected_by?.length) head.push(`corrections filed separately and not yet folded in: ${data.corrected_by.join(" ")}`);
	if (data.folded?.length) head.push(`folded in: ${data.folded.map((f) => `${f.book} at edition ${f.edition}`).join(", ")}`);
	const compact = opts.chapter !== undefined && !opts.review_notes;
	const verdict = verdictAtEdition(data, edition);
	if (verdict)
		head.push(
			`review: ${verdict.result} at edition ${verdict.edition} by ${verdict.lane}, ${verdict.date}${!compact && verdict.note ? `: ${verdict.note}` : ""}`,
		);
	else head.push("review: none on or before this edition");
	if (data.closed && (data.closed.edition ?? book.edition) <= edition)
		head.push(
			`author's closing note at edition ${data.closed.edition ?? book.edition} (${data.closed.lane}, ${data.closed.date})${compact ? "" : `: ${data.closed.note}`}`,
		);
	for (const [chapter, why] of Object.entries(data.needs_revision ?? {})) {
		if (edition === book.edition && (!compact || chapter === opts.chapter)) head.push(`NEEDS REVISION: chapter "${chapter}" ${why}`);
	}
	const failing = (data.passage_reviews ?? []).filter((p) => p.edition === edition);
	if (compact && failing.length) head.push(`${failing.length} edition passage notes available with review_notes:true.`);
	else
		for (const p of failing) {
			head.push(`passage returned by ${p.lane}: "${String(p.passage).slice(0, 140)}": ${p.note}`);
			if (p.occurrences)
				head.push(`Check every citation of ${p.related_fact}: ${p.occurrences.map((o) => `${o.chapter} lines ${o.lines.join(",")}`).join("; ")}`);
		}

	const stale = await staleFootnotes(env, compact ? (chapters.get(opts.chapter!) ?? "") : text);
	if (stale.length) head.push(`cited facts no longer served or past review: ${stale.join(" ")}`);

	const contents: string[] = [];
	for (const p of parts) {
		const own = splitChapters(await bookText(env, p.id, p.edition));
		contents.push(`  Part ${p.position ?? ""}: ${p.title} (${p.id}, edition ${p.edition})`);
		for (const [name, body] of own) contents.push(`    ${p.title} / ${name} (${body.length} characters)`);
	}
	if (opts.abstract || (opts.chapter === undefined && (text.length > 60_000 || parts.length))) {
		const list = [...chapters.entries()].map(([name, body]) => `  ${name} (${body.length} characters)`);
		return [
			...head,
			"",
			"## Abstract",
			(chapters.get("Abstract") ?? "").trim(),
			"",
			'Chapters (read one with chapter; a part\'s chapter as "Part title / Chapter"):',
			...list,
			...contents,
		].join("\n");
	}
	if (opts.chapter !== undefined) {
		const body = chapters.get(opts.chapter);
		if (body === undefined) return refuse(`${id} has no chapter "${opts.chapter}". Its chapters are: ${[...chapters.keys()].join(", ")}`);
		return [...head, "", `## ${opts.chapter}`, "", body.trim(), ...(await shownWith(env, book.id, body, opts.chapter))].join("\n");
	}
	return [...head, "", text, ...(await shownWith(env, book.id, text))].join("\n");
}

/** What a reader of the page sees beside its words, for an agent that is given only the words. */
async function shownWith(env: Env, book: string, text: string, chapter?: string): Promise<string[]> {
	const attached = (await attachedTo(env, book, chapter)).filter((item) => item.book === book);
	const lines = attached.map(
		(item) => `  ${chapter === undefined ? `"${item.chapter}": ` : ""}${mediaLine(item)}${item.caption ? ` (caption: ${item.caption})` : ""}`,
	);
	if (lines.length) lines.unshift("", chapter === undefined ? "Media attached to its chapters:" : "Media attached to this chapter:");
	if (lines.length || embeds(text).size) lines.push("", "To see a picture or a document shown here, read its id.");
	return lines;
}

async function staleFootnotes(env: Env, text: string): Promise<string[]> {
	const out: string[] = [];
	for (const part of chunks([...footnotes(text)])) {
		const rows = await env.DB.prepare(
			`SELECT id, status, review_by FROM facts WHERE id IN (${part.map(() => "?").join(",")}) AND (status IN ('retired','contested') OR (status='proposed' AND EXISTS (SELECT 1 FROM json_each(data,'$.verdicts') v WHERE json_extract(v.value,'$.verdict') NOT IN ('supported','could_not_check'))) OR (review_by IS NOT NULL AND review_by < ?))`,
		)
			.bind(...part, today())
			.all<{ id: string; status: string; review_by: string | null }>();
		for (const row of rows.results)
			out.push(
				`${row.id} (${row.status === "proposed" && (!row.review_by || row.review_by >= today()) ? "returned" : row.status === "checked" || row.status === "proposed" ? "past review date" : row.status})`,
			);
	}
	return out.sort();
}

export async function listBooks(env: Env, args: { kind?: string; lane?: string; inquiry?: string }): Promise<string> {
	const where: string[] = ["folded_into IS NULL", "part_of IS NULL"];
	const binds: unknown[] = [];
	if (args.kind) {
		where.push("kind = ?");
		binds.push(args.kind);
	}
	if (args.lane) {
		where.push("lane = ?");
		binds.push(args.lane);
	}
	if (args.inquiry) {
		where.push("inquiry = ?");
		binds.push(args.inquiry);
	}
	const rows = await env.DB.prepare(`SELECT * FROM books WHERE ${where.join(" AND ")} ORDER BY id`)
		.bind(...binds)
		.all<BookRow>();
	const partRows = (await env.DB.prepare("SELECT * FROM books WHERE part_of IS NOT NULL AND folded_into IS NULL ORDER BY position, id").all<BookRow>()).results;
	const lines = rows.results.flatMap((b) => {
		const data = json<BookData>(b.data, {});
		const marks = [
			data.result ? `review: ${data.result.result}` : "unreviewed",
			data.closed ? "closed" : "",
			data.needs_revision ? "needs revision" : "",
			data.corrected_by?.length ? `separate corrections to fold in: ${data.corrected_by.join(" ")}` : "",
		]
			.filter(Boolean)
			.join("; ");
		const parts = partRows.filter((p) => p.part_of === b.id).map((p) => `    part ${p.position ?? "?"}: ${p.id} [edition ${p.edition}] ${p.title}`);
		return [`${b.id} [${b.kind}, edition ${b.edition}, ${b.lane}; ${marks}] ${b.title}`, ...parts];
	});
	lines.push(`${rows.results.length} books`);
	return lines.join("\n");
}
