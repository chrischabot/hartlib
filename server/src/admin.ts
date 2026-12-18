// Owner-only upkeep: bringing a folder library into the catalogue, and rebuilding the semantic index.
import { chapterEntries } from "./books";
import { type Env, indexing, json, severally, unindexing } from "./core";
import { bookItems, SENDING, sendItem, unindexSemantic } from "./meaning";
import { finishMedia, type MediaRow, mediaText, semanticMedia } from "./media";
import type { BookReview, Evidence, FactData, SourceData } from "./records";
import { sourceText } from "./sources";
import { embeds, footnotes, normalizeText, parts, sha256, splitChapters } from "./text";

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
	const index = (kind: string, ref: string, part: string, title: string, text: string): void =>
		void statements.push(...indexing(env, kind, ref, part, title, text));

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
		statements.push(...unindexing(env, [row.id]));
		for (const [i, part] of parts(text).entries()) index(row.specimen ? "specimen" : "source", row.id, `text:${i}`, row.title, part);
		done.sources = (done.sources ?? 0) + 1;
	}

	if (body.sources?.length) statements.push(env.DB.prepare("DELETE FROM proven"));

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
		if (fact.status === "retired") statements.push(...unindexing(env, [fact.id]));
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
			env.DB.prepare(
				"INSERT OR REPLACE INTO book_text (book_id, edition, text, size, lane, date, note) VALUES (?1, ?2, ?3, length(?3), ?4, ?5, 'imported')",
			).bind(id, edition, text, lane, date),
		);
		for (const earlier of editions ?? []) {
			statements.push(
				env.DB.prepare(
					"INSERT OR REPLACE INTO book_text (book_id, edition, text, size, lane, date, note) VALUES (?1, ?2, ?3, length(?3), ?4, ?5, 'imported')",
				).bind(id, earlier.edition, earlier.text, lane, date),
			);
		}
		statements.push(...unindexing(env, [id]));
		for (const [name, chapter] of splitChapters(text)) index("book", id, name, `${title}: ${name}`, chapter);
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

/** Which parts of these records the full-text index holds. */
async function entriesOf(env: Env, refs: string[]): Promise<Map<string, Set<string>>> {
	const rows = await env.DB.prepare("SELECT ref, part FROM search_rows WHERE ref IN (SELECT value FROM json_each(?))")
		.bind(JSON.stringify(refs))
		.all<{ ref: string; part: string }>();
	const held = new Map(refs.map((ref) => [ref, new Set<string>()]));
	for (const { ref, part } of rows.results) held.get(ref)!.add(part);
	return held;
}

/** Upload a slice of the catalogue to the semantic index, and put back what the full-text index lacks of it. Call repeatedly with the returned `next` until it is null. */
export async function reindex(env: Env, kind: string, after: string, count: number): Promise<{ indexed: number; next: string | null; error?: string }> {
	if (!env.SEARCH) return { indexed: 0, next: null, error: "no semantic index is bound" };
	if (kind === "gone") return removeGone(env, after, count);
	let rows: Array<{ id: string; name: string; content: string }> = [];
	/** Where the next slice of books begins, since a book is many items. */
	let last: string | null | undefined;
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
		const held = await entriesOf(
			env,
			found.results.map((f) => f.id),
		);
		for (const f of found.results)
			if (!held.get(f.id)!.has("text"))
				await env.DB.batch(indexing(env, "fact", f.id, "text", [f.subject, f.key].filter(Boolean).join(" "), `${f.text}\n${f.attribution}`));
		rows = found.results.map((f) => ({
			id: f.id,
			name: `fact-${f.id}.md`,
			content: `Fact ${f.id}${f.subject ? ` (${[f.subject, f.key].filter(Boolean).join(" ")})` : ""}. ${f.text}\nAttributed to: ${f.attribution}`,
		}));
	} else if (kind === "media") {
		const found = await env.DB.prepare("SELECT * FROM media WHERE id > ? ORDER BY id LIMIT ?").bind(after, count).all<MediaRow>();
		// An item whose adding was cut short is made whole here too, or no search would find it.
		for (const m of found.results) await finishMedia(env, m);
		for (const m of found.results) rows.push({ id: m.id, name: `media-${m.id}.md`, content: semanticMedia(m, await mediaText(env, m.id)) });
	} else {
		const found = await env.DB.prepare(
			"SELECT b.id, b.title, b.kind, t.text FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition WHERE b.id > ? AND b.folded_into IS NULL ORDER BY b.id LIMIT ?",
		)
			.bind(after, count)
			.all<{ id: string; title: string; kind: string; text: string }>();
		last = found.results.length === count ? found.results.at(-1)!.id : null;
		const held = await entriesOf(
			env,
			found.results.map((b) => b.id),
		);
		for (const b of found.results) {
			const lacking = new Set([...splitChapters(b.text).keys()].filter((name) => !held.get(b.id)!.has(name)));
			if (lacking.size) await env.DB.batch(chapterEntries(env, b, b.text, lacking));
		}
		rows = found.results.flatMap((b) => bookItems(b, b.text).map((item) => ({ id: b.id, ...item })));
	}
	let indexed = 0;
	let error: string | undefined;
	// Some together: one at a time, a thousand facts take most of an hour.
	const { SEARCH } = env;
	await severally(rows, SENDING, (row) =>
		sendItem(SEARCH, row).then(
			() => void indexed++,
			(reason) => {
				error = `${row.id}: ${String(reason).slice(0, 200)}`;
			},
		),
	);
	return { indexed, next: last === undefined ? (rows.length === count ? rows.at(-1)!.id : null) : last, error };
}

/** Takes out of the index by meaning what no search shows any more: left there, it fills the few places an answer has. */
async function removeGone(env: Env, after: string, count: number): Promise<{ indexed: number; next: string | null; error?: string }> {
	const gone = await env.DB.prepare(
		`SELECT name FROM (SELECT 'fact-' || id AS name FROM facts WHERE status = 'retired'
		UNION ALL SELECT 'book-' || id FROM books WHERE folded_into IS NOT NULL
		UNION ALL SELECT 'source-' || id FROM sources WHERE status = 'purged') WHERE name > ? ORDER BY name LIMIT ?`,
	)
		.bind(after, count)
		.all<{ name: string }>();
	const names = gone.results.map((row) => row.name);
	const left = await unindexSemantic(env, names);
	return {
		indexed: names.length - left.length,
		next: names.length === count ? names.at(-1)! : null,
		...(left.length ? { error: `could not be removed: ${left.join(" ")}` } : {}),
	};
}

/** What a fact's quotations rest on. While it is the same, a passage once found in its source is there still: a stored copy is never edited. */
const sealOf = (evidence: string, sources: string[], shas: Map<string, string | null>): Promise<string> | null =>
	sources.every((id) => shas.get(id)) ? sha256(JSON.stringify([evidence, sources.map((id) => shas.get(id))])) : null;

/**
 * The catalogue checked against itself: every quotation is in its stored copy, every checked fact has a supporting
 * verdict, every footnote and every placed or attached media item resolves, and every earlier edition can be put
 * together. Every record a search should find is in the full-text index. A quotation found sound before is passed over unless its evidence changed, or everything is asked for (full).
 */
export async function check(
	env: Env,
	after: string,
	count: number,
	full = false,
): Promise<{ checked: number; read: number; next: string | null; problems: string[] }> {
	const problems: string[] = [];
	const facts = await env.DB.prepare(
		"SELECT f.id, f.status, f.evidence, f.data, p.seal FROM facts f LEFT JOIN proven p ON p.fact = f.id WHERE f.id > ? ORDER BY f.id LIMIT ?",
	)
		.bind(after, count)
		.all<{ id: string; status: string; evidence: string; data: string; seal: string | null }>();
	const quoting: Array<{ fact: string; evidence: string; held: string | null; quotes: Array<{ source: string; quote: string }> }> = [];
	for (const fact of facts.results) {
		const evidence = json<Evidence>(fact.evidence, {});
		const data = json<FactData>(fact.data, {});
		if (evidence.kind === "quotation" && fact.status !== "retired")
			quoting.push({
				fact: fact.id,
				evidence: fact.evidence,
				held: fact.seal,
				quotes: [evidence, ...(evidence.more ?? [])].map((item) => ({ source: item.source ?? "", quote: item.quote ?? "" })),
			});
		if (fact.status === "checked" && !(data.verdicts ?? []).some((v) => v.verdict === "supported"))
			problems.push(`${fact.id} is checked without a supporting verdict`);
	}
	const cited = [...new Set(quoting.flatMap(({ quotes }) => quotes.map(({ source }) => source)))];
	const rows = await env.DB.prepare("SELECT id, sha256 FROM sources WHERE status != 'purged' AND id IN (SELECT value FROM json_each(?))")
		.bind(JSON.stringify(cited))
		.all<{ id: string; sha256: string | null }>();
	const shas = new Map(rows.results.map((row) => [row.id, row.sha256]));
	const quoted = new Map<string, Array<{ fact: string; quote: string }>>();
	const seals = new Map<string, string>();
	for (const { fact, evidence, held, quotes } of quoting) {
		const seal = await sealOf(
			evidence,
			quotes.map(({ source }) => source),
			shas,
		);
		if (seal && seal === held && !full) continue;
		if (seal) seals.set(fact, seal);
		for (const { source, quote } of quotes) quoted.set(source, [...(quoted.get(source) ?? []), { fact, quote }]);
	}
	// One stored copy at a time: a hundred of them together are more than the Worker's memory.
	for (const [source, quotes] of quoted) {
		const text = await sourceText(env, source).then(normalizeText, () => null);
		for (const { fact, quote } of quotes) {
			if (text?.includes(normalizeText(quote))) continue;
			seals.delete(fact);
			problems.push(text === null ? `${fact} cites ${source}, which has no stored copy` : `${fact}: its passage is not in ${source}`);
		}
	}
	if (seals.size)
		await env.DB.prepare("INSERT OR REPLACE INTO proven (fact, seal) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)")
			.bind(JSON.stringify([...seals]))
			.run();
	if (!after) problems.push(...(await checkBooks(env)));
	return { checked: facts.results.length, read: quoted.size, next: facts.results.length === count ? facts.results.at(-1)!.id : null, problems };
}

async function checkBooks(env: Env): Promise<string[]> {
	const problems: string[] = [];
	const [facts, items, attached, books, broken, entries, lost] = await Promise.all([
		env.DB.prepare("SELECT id FROM facts").all<{ id: string }>(),
		env.DB.prepare("SELECT id FROM media").all<{ id: string }>(),
		env.DB.prepare("SELECT book, chapter, media FROM attachments").all<{ book: string; chapter: string; media: string }>(),
		env.DB.prepare("SELECT id, folded_into FROM books").all<{ id: string; folded_into: string | null }>(),
		env.DB.prepare(
			"SELECT DISTINCT t.book_id, t.edition FROM book_text t, json_each(t.pieces) p WHERE t.pieces IS NOT NULL AND NOT EXISTS (SELECT 1 FROM book_pieces k WHERE k.book_id = t.book_id AND k.sha = p.value) LIMIT 20",
		).all<{ book_id: string; edition: number }>(),
		env.DB.prepare("SELECT ref, part FROM search_rows WHERE ref >= 'B' AND ref < 'C'").all<{ ref: string; part: string }>(),
		env.DB.prepare(
			`SELECT id FROM facts WHERE status != 'retired' AND NOT EXISTS (SELECT 1 FROM search_rows WHERE ref = facts.id)
			UNION ALL SELECT t.id FROM source_text t JOIN sources s ON s.id = t.id WHERE s.status != 'purged' AND NOT EXISTS (SELECT 1 FROM search_rows WHERE ref = t.id AND part = 'text:' || t.part)
			UNION ALL SELECT id FROM media WHERE NOT EXISTS (SELECT 1 FROM search_rows WHERE ref = media.id) LIMIT 20`,
		).all<{ id: string }>(),
	]);
	const indexed = new Set(entries.results.map(({ ref, part }) => `${ref}|${part}`));
	for (const { id } of lost.results) problems.push(`${id} is not in the full-text index`);
	for (const { book_id, edition } of broken.results) problems.push(`${book_id} edition ${edition} has lost a chapter`);
	const known = new Set(facts.results.map((f) => f.id));
	const media = new Set(items.results.map((m) => m.id));
	// A few texts at a time, for the same reason as the stored copies.
	await severally(books.results, 4, async ({ id, folded_into }) => {
		const text =
			(await env.DB.prepare("SELECT t.text FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition WHERE b.id = ?")
				.bind(id)
				.first<string>("text")) ?? "";
		for (const cited of footnotes(text)) if (!known.has(cited)) problems.push(`${id} cites ${cited}, which does not exist`);
		for (const placed of embeds(text)) if (!media.has(placed)) problems.push(`${id} shows ${placed}, which does not exist`);
		const chapters = splitChapters(text);
		if (!folded_into)
			for (const name of chapters.keys()) if (!indexed.has(`${id}|${name}`)) problems.push(`${id}, chapter "${name}", is not in the full-text index`);
		for (const a of attached.results.filter((a) => a.book === id))
			if (!chapters.has(a.chapter)) problems.push(`${a.media} is attached to ${id}, chapter "${a.chapter}", which does not exist`);
	});
	return problems;
}
