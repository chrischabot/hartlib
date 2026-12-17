// Owner-only upkeep: bringing a folder library into the catalogue, and rebuilding the semantic index.
import { type Env, json } from "./core";
import { type MediaRow, mediaText, semanticMedia } from "./media";
import type { BookReview, Evidence, FactData, SourceData } from "./records";
import { sourceText } from "./sources";
import { embeds, footnotes, normalizeText, parts, splitChapters } from "./text";

/** A record as the folder library wrote it: the fields the catalogue has columns for, and others that go into data. */
type Filed<Columns> = Columns & { [more: string]: unknown };

interface ImportBody {
	sources?: Array<{
		row: Filed<{ id: string; title: string; lane: string; media?: string; status?: string; specimen?: boolean }>;
		text: string;
		blob_key?: string;
	}>;
	facts?: Array<Filed<{ id: string; text: string; attribution: string; status: string; subject?: string; key?: string }>>;
	books?: Array<{
		row: Filed<{
			id: string;
			title: string;
			lane: string;
			date: string;
			result?: BookReview;
			results?: BookReview[];
			closed?: unknown;
			needs_revision?: unknown;
		}>;
		text: string;
		editions?: Array<{ edition: number; text: string }>;
	}>;
	inquiries?: Array<Filed<{ id: string; budget?: number }>>;
	requests?: Array<Filed<{ id: string; status: string }>>;
	notes?: Array<Filed<{ id: string }>>;
	events?: Array<{ n: number; date?: string; at?: string; lane?: string; action: string; ref?: string }>;
	counters?: Record<string, number>;
}

const FACT_COLUMNS = new Set([
	"id",
	"text",
	"label",
	"attribution",
	"status",
	"lane",
	"family",
	"subject",
	"key",
	"value",
	"evidence",
	"review_by",
	"date",
	"batch",
]);
const SOURCE_COLUMNS = [
	"id",
	"url",
	"norm",
	"title",
	"why",
	"rating",
	"read_via",
	"witness",
	"specimen",
	"media",
	"status",
	"captured",
	"lane",
	"sha256",
	"previous",
];

/** Idempotent: every record replaces the one with its id, so an interrupted import is simply run again. */
export async function importRecords(env: Env, body: ImportBody): Promise<Record<string, number>> {
	const statements: D1PreparedStatement[] = [];
	const done: Record<string, number> = {};
	const index = (kind: string, ref: string, part: string, title: string, text: string): void => {
		statements.push(env.DB.prepare("DELETE FROM search_idx WHERE ref = ? AND part = ?").bind(ref, part));
		statements.push(
			env.DB.prepare("INSERT INTO search_idx (kind, ref, part, title, body) VALUES (?, ?, ?, ?, ?)").bind(kind, ref, part, title, text.slice(0, 400_000)),
		);
	};

	for (const { row, text, blob_key } of body.sources ?? []) {
		const data: SourceData & Record<string, unknown> = {};
		for (const [k, v] of Object.entries(row)) if (!SOURCE_COLUMNS.includes(k)) data[k] = v;
		if (row.media === "image") data.description_by ??= row.lane;
		statements.push(
			env.DB.prepare(
				"INSERT OR REPLACE INTO sources (id, url, norm, title, why, rating, read_via, witness, specimen, media, status, captured, lane, sha256, previous, blob_key, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			).bind(
				row.id,
				row.url,
				row.norm,
				row.title,
				row.why ?? null,
				row.rating ?? null,
				row.read_via,
				row.witness,
				row.specimen ? 1 : 0,
				row.media ?? "text",
				row.status ?? "read",
				row.captured,
				row.lane,
				row.sha256 ?? null,
				row.previous ?? null,
				blob_key ?? null,
				JSON.stringify(data),
			),
			env.DB.prepare("DELETE FROM source_text WHERE id = ?").bind(row.id),
			...parts(text).map((part, i) => env.DB.prepare("INSERT INTO source_text (id, part, text) VALUES (?, ?, ?)").bind(row.id, i, part)),
		);
		statements.push(env.DB.prepare("DELETE FROM search_idx WHERE ref = ?").bind(row.id));
		for (const [i, part] of parts(text).entries()) index(row.specimen ? "specimen" : "source", row.id, `text:${i}`, row.title, part);
		done.sources = (done.sources ?? 0) + 1;
	}

	for (const fact of body.facts ?? []) {
		const data: FactData & Record<string, unknown> = {};
		for (const [k, v] of Object.entries(fact)) if (!FACT_COLUMNS.has(k)) data[k] = v;
		// The folder library named one successor; the catalogue keeps a list.
		if (data.successor !== undefined) {
			data.successors = data.successor
				? String(data.successor)
						.split(/[\s,]+/)
						.filter(Boolean)
				: [];
			delete data.successor;
		}
		data.verdicts ??= [];
		statements.push(
			env.DB.prepare(
				"INSERT OR REPLACE INTO facts (id, text, label, attribution, status, lane, family, subject, key, value, evidence, review_by, date, batch, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			).bind(
				fact.id,
				fact.text,
				fact.label,
				fact.attribution,
				fact.status,
				fact.lane,
				fact.family,
				fact.subject ?? null,
				fact.key ?? null,
				fact.value === undefined || fact.value === null ? null : JSON.stringify(fact.value),
				JSON.stringify(fact.evidence),
				fact.review_by ?? null,
				fact.date,
				fact.batch ?? null,
				JSON.stringify(data),
			),
		);
		if (fact.status === "retired") statements.push(env.DB.prepare("DELETE FROM search_idx WHERE ref = ?").bind(fact.id));
		else index("fact", fact.id, "text", [fact.subject, fact.key].filter(Boolean).join(" "), `${fact.text}\n${fact.attribution}`);
		done.facts = (done.facts ?? 0) + 1;
	}

	for (const { row, text, editions } of body.books ?? []) {
		const { id, kind, title, edition, lane, family, date, inquiry, file: _file, ...rest } = row;
		if (rest.result && !rest.results) rest.results = [rest.result];
		if (rest.closed === true) rest.closed = { lane, note: "closed in the folder library", date };
		if (typeof rest.needs_revision === "string") rest.needs_revision = { "(see the book)": rest.needs_revision };
		statements.push(
			env.DB.prepare("INSERT OR REPLACE INTO books (id, kind, title, edition, lane, family, date, inquiry, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(
				id,
				kind,
				title,
				edition,
				lane,
				family,
				date,
				inquiry ?? null,
				JSON.stringify(rest),
			),
			env.DB.prepare("INSERT OR REPLACE INTO book_text (book_id, edition, text, lane, date, note) VALUES (?, ?, ?, ?, ?, 'imported')").bind(
				id,
				edition,
				text,
				lane,
				date,
			),
		);
		for (const earlier of editions ?? []) {
			statements.push(
				env.DB.prepare("INSERT OR REPLACE INTO book_text (book_id, edition, text, lane, date, note) VALUES (?, ?, ?, ?, ?, 'imported')").bind(
					id,
					earlier.edition,
					earlier.text,
					lane,
					date,
				),
			);
		}
		statements.push(env.DB.prepare("DELETE FROM search_idx WHERE ref = ?").bind(id));
		for (const [name, chapter] of splitChapters(text)) {
			statements.push(
				env.DB.prepare("INSERT INTO search_idx (kind, ref, part, title, body) VALUES ('book', ?, ?, ?, ?)").bind(id, name, `${title}: ${name}`, chapter),
			);
		}
		done.books = (done.books ?? 0) + 1;
	}

	for (const inquiry of body.inquiries ?? []) {
		const { id, state, notebook, sittings, budget, opened_by, opened, ...statement } = inquiry;
		statements.push(
			env.DB.prepare(
				"INSERT OR REPLACE INTO inquiries (id, state, statement, notebook, sittings, budget, opened_by, opened) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			).bind(id, state, JSON.stringify(statement), notebook ?? "", sittings ?? 0, Number.isInteger(budget) ? budget : 40, opened_by, opened),
		);
		done.inquiries = (done.inquiries ?? 0) + 1;
	}

	for (const request of body.requests ?? []) {
		const { id, to, kind, status, from, from_family, accepted_by, date, ...data } = request;
		statements.push(
			env.DB.prepare(
				"INSERT OR REPLACE INTO requests (id, to_lane, kind, status, from_lane, from_family, accepted_by, accepted_until, date, data) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)",
			).bind(
				id,
				to,
				kind,
				status === "accepted" ? "open" : status,
				from,
				from_family,
				status === "accepted" ? null : (accepted_by ?? null),
				date,
				JSON.stringify(data),
			),
		);
		done.requests = (done.requests ?? 0) + 1;
	}

	for (const note of body.notes ?? []) {
		statements.push(
			env.DB.prepare("INSERT OR REPLACE INTO notes (id, on_id, lane, date, text) VALUES (?, ?, ?, ?, ?)").bind(
				note.id,
				note.on ?? null,
				note.lane,
				note.date,
				note.text,
			),
		);
		done.notes = (done.notes ?? 0) + 1;
	}

	for (const event of body.events ?? []) {
		// Numbered, so that running the import again replaces these lines and does not repeat them.
		const detail = JSON.stringify({ imported: event.n });
		statements.push(
			env.DB.prepare("DELETE FROM events WHERE detail = ?").bind(detail),
			env.DB.prepare("INSERT INTO events (at, lane, action, ref, detail) VALUES (?, ?, ?, ?, ?)").bind(
				event.date ?? event.at,
				event.lane ?? "unknown",
				event.action,
				event.ref ?? "",
				detail,
			),
		);
		done.events = (done.events ?? 0) + 1;
	}

	for (const [name, value] of Object.entries(body.counters ?? {})) {
		statements.push(env.DB.prepare("UPDATE counters SET value = MAX(value, ?) WHERE name = ?").bind(value, name));
	}

	for (let i = 0; i < statements.length; i += 40) await env.DB.batch(statements.slice(i, i + 40));
	return done;
}

/** Upload a slice of the catalogue to the semantic index. Call repeatedly with the returned `next` until it is null. */
export async function reindex(env: Env, kind: string, after: string, count: number): Promise<{ indexed: number; next: string | null; error?: string }> {
	if (!env.SEARCH) return { indexed: 0, next: null, error: "no semantic index is bound" };
	let rows: Array<{ id: string; name: string; content: string }> = [];
	if (kind === "source") {
		const found = await env.DB.prepare("SELECT id, title, url FROM sources WHERE id > ? AND specimen = 0 AND status != 'purged' ORDER BY id LIMIT ?")
			.bind(after, count)
			.all<{ id: string; title: string; url: string }>();
		for (const s of found.results)
			rows.push({ id: s.id, name: `source-${s.id}.md`, content: `# ${s.title}\n\nSource ${s.id}. ${s.url}\n\n${await sourceText(env, s.id)}` });
	} else if (kind === "fact") {
		const found = await env.DB.prepare("SELECT id, text, attribution, subject, key FROM facts WHERE id > ? AND status != 'retired' ORDER BY id LIMIT ?")
			.bind(after, count)
			.all<{ id: string; text: string; attribution: string; subject: string | null; key: string | null }>();
		rows = found.results.map((f) => ({
			id: f.id,
			name: `fact-${f.id}.md`,
			content: `Fact ${f.id}${f.subject ? ` (${[f.subject, f.key].filter(Boolean).join(" ")})` : ""}. ${f.text}\nAttributed to: ${f.attribution}`,
		}));
	} else if (kind === "media") {
		const found = await env.DB.prepare("SELECT * FROM media WHERE id > ? ORDER BY id LIMIT ?").bind(after, count).all<MediaRow>();
		for (const m of found.results) rows.push({ id: m.id, name: `media-${m.id}.md`, content: semanticMedia(m, await mediaText(env, m.id)) });
	} else {
		const found = await env.DB.prepare(
			"SELECT b.id, b.title, b.kind, t.text FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition WHERE b.id > ? AND b.folded_into IS NULL ORDER BY b.id LIMIT ?",
		)
			.bind(after, count)
			.all<{ id: string; title: string; kind: string; text: string }>();
		rows = found.results.map((b) => ({ id: b.id, name: `book-${b.id}.md`, content: `# ${b.title}\n\nBook ${b.id} (${b.kind}).\n\n${b.text}` }));
	}
	let indexed = 0;
	let error: string | undefined;
	// Sent together: one at a time, a thousand facts take most of an hour.
	const sent = await Promise.allSettled(rows.map((row) => env.SEARCH!.items.upload(row.name, row.content.slice(0, 3_500_000))));
	sent.forEach((result, i) => {
		if (result.status === "fulfilled") indexed++;
		else error = `${rows[i]!.id}: ${String(result.reason).slice(0, 200)}`;
	});
	return { indexed, next: rows.length === count ? rows.at(-1)!.id : null, error };
}

/** The catalogue checked against itself: every quotation is in its stored copy, every checked fact has a supporting verdict, every footnote and every placed or attached media item resolves. */
export async function check(env: Env, after: string, count: number): Promise<{ checked: number; next: string | null; problems: string[] }> {
	const problems: string[] = [];
	const facts = await env.DB.prepare("SELECT id, status, family, evidence, data FROM facts WHERE id > ? ORDER BY id LIMIT ?")
		.bind(after, count)
		.all<{ id: string; status: string; family: string; evidence: string; data: string }>();
	const texts = new Map<string, string | null>();
	const copy = async (id: string): Promise<string | null> => {
		if (!texts.has(id)) texts.set(id, await sourceText(env, id).then(normalizeText, () => null));
		return texts.get(id)!;
	};
	for (const fact of facts.results) {
		const evidence = json<Evidence>(fact.evidence, {});
		const data = json<FactData>(fact.data, {});
		if (evidence.kind === "quotation" && fact.status !== "retired") {
			for (const item of [evidence, ...(evidence.more ?? [])]) {
				const text = await copy(item.source ?? "");
				if (text === null) problems.push(`${fact.id} cites ${item.source}, which has no stored copy`);
				else if (!text.includes(normalizeText(item.quote ?? ""))) problems.push(`${fact.id}: its passage is not in ${item.source}`);
			}
		}
		const verdicts = data.verdicts ?? [];
		if (fact.status === "checked" && !verdicts.some((v) => v.verdict === "supported")) problems.push(`${fact.id} is checked without a supporting verdict`);
	}
	if (!after) {
		const known = new Set((await env.DB.prepare("SELECT id FROM facts").all<{ id: string }>()).results.map((f) => f.id));
		const books = await env.DB.prepare("SELECT b.id, t.text FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition").all<{
			id: string;
			text: string;
		}>();
		for (const book of books.results)
			for (const cited of footnotes(book.text)) if (!known.has(cited)) problems.push(`${book.id} cites ${cited}, which does not exist`);
		const media = new Set((await env.DB.prepare("SELECT id FROM media").all<{ id: string }>()).results.map((m) => m.id));
		for (const book of books.results)
			for (const placed of embeds(book.text)) if (!media.has(placed)) problems.push(`${book.id} shows ${placed}, which does not exist`);
		const texts = new Map(books.results.map((book) => [book.id, book.text]));
		const attached = await env.DB.prepare("SELECT book, chapter, media FROM attachments").all<{ book: string; chapter: string; media: string }>();
		for (const a of attached.results)
			if (!splitChapters(texts.get(a.book) ?? "").has(a.chapter))
				problems.push(`${a.media} is attached to ${a.book}, chapter "${a.chapter}", which does not exist`);
	}
	return { checked: facts.results.length, next: facts.results.length === count ? facts.results.at(-1)!.id : null, problems };
}
