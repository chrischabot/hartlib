// What the reading room reads from the catalogue: shelves, books split into chapters, facts with their
// passages, excerpts of stored sources, search hits and the feed of recent revisions. Nothing here writes
// to the library; the only write is the reader's own marks.

import { partKey, slug } from "../../web/route";
import type { Book, BookSummary, Chapter, Excerpt, Fact, LatestItem, Marks, SearchHit, Shelf } from "../../web/types";
import { type Env, json, Refusal } from "../core";
import { bookText } from "../editions";
import { type FactRow, returned } from "../facts";
import type { BookData, Evidence, FactData } from "../records";
import { type SourceRow, sourceText } from "../sources";
import { matchOf, now, passage, phrases, RANKED, terms } from "../text";
import { preview, renderChapter } from "./markdown";
import { mediaIn } from "./media";

interface BookRow {
	id: string;
	kind: string;
	title: string;
	edition: number;
	date: string;
	inquiry: string | null;
	shelf: string | null;
}

/** Words that every title on a shelf repeats, such as ": dossier", come off for the sidebar. */
function shorten(titles: string[]): (title: string) => string {
	const count = new Map<string, number>();
	const add = (key: string): void => void count.set(key, (count.get(key) ?? 0) + 1);
	for (const title of titles) {
		const seen = new Set<string>();
		for (const m of title.matchAll(/(: | across | \. )/g)) {
			seen.add(`>${title.slice(m.index)}`);
			seen.add(`<${title.slice(0, m.index + m[0].length)}`);
		}
		for (const key of seen) add(key);
	}
	const common = [...count]
		.filter(([, n]) => n >= 3 && n >= titles.length / 3)
		.map(([key]) => key)
		.sort((a, b) => b.length - a.length);
	return (title) => {
		for (const key of common) {
			const part = key.slice(1);
			if (key[0] === ">" && title.endsWith(part) && title.length - part.length >= 3) return title.slice(0, -part.length);
			if (key[0] === "<" && title.startsWith(part) && title.length - part.length >= 3) {
				const rest = title.slice(part.length);
				return rest[0]!.toUpperCase() + rest.slice(1);
			}
		}
		return title;
	};
}

/** The reader's newest mark in each book. A reader seen for the first time is given a baseline: everything on the shelves now counts as read. */
async function newestMarks(env: Env, reader: string): Promise<Map<string, number>> {
	let rows = (await env.DB.prepare("SELECT book, MAX(edition) AS e FROM marks WHERE reader = ? GROUP BY book").bind(reader).all<{ book: string; e: number }>())
		.results;
	if (!rows.length) {
		await env.DB.prepare("INSERT OR IGNORE INTO marks (reader, book, chapter, edition, at) SELECT ?, id, '', edition, ? FROM books").bind(reader, now()).run();
		rows = (await env.DB.prepare("SELECT book, MAX(edition) AS e FROM marks WHERE reader = ? GROUP BY book").bind(reader).all<{ book: string; e: number }>())
			.results;
	}
	return new Map(rows.map((r) => [r.book, r.e]));
}

export async function shelves(env: Env, reader: string): Promise<Shelf[]> {
	const [books, parts, marks] = await Promise.all([
		env.DB.prepare(
			"SELECT b.id, b.kind, b.title, b.edition, b.date, b.inquiry, json_extract(i.statement, '$.shelf') AS shelf FROM books b LEFT JOIN inquiries i ON i.id = b.inquiry WHERE b.folded_into IS NULL AND b.part_of IS NULL ORDER BY b.id",
		).all<BookRow>(),
		env.DB.prepare("SELECT id, part_of, edition, date FROM books WHERE part_of IS NOT NULL AND folded_into IS NULL").all<{
			id: string;
			part_of: string;
			edition: number;
			date: string;
		}>(),
		newestMarks(env, reader),
	]);
	// A book in parts changes whenever any part does; its version counts every edition of every part.
	const partsOf = new Map<string, Array<{ id: string; edition: number; date: string }>>();
	for (const p of parts.results) partsOf.set(p.part_of, [...(partsOf.get(p.part_of) ?? []), p]);
	const groups = new Map<string, BookRow[]>();
	const reports: BookRow[] = [];
	for (const book of books.results) {
		if (book.kind === "report") reports.push(book);
		else {
			const name = book.shelf || "Other studies";
			groups.set(name, [...(groups.get(name) ?? []), book]);
		}
	}
	const summary =
		(short: (t: string) => string) =>
		(b: BookRow): BookSummary => {
			const own = partsOf.get(b.id) ?? [];
			return {
				id: b.id,
				title: b.title,
				short: short(b.title),
				kind: b.kind,
				edition: b.edition,
				date: [b.date, ...own.map((p) => p.date)].sort().at(-1)!,
				fresh: b.edition > (marks.get(b.id) ?? 0) || own.some((p) => p.edition > (marks.get(p.id) ?? 0)),
				...(own.length ? { version: own.reduce((n, p) => n + p.edition, b.edition) } : {}),
			};
		};
	const out: Shelf[] = [...groups].map(([name, list]) => ({ name, books: list.map(summary(shorten(list.map((b) => b.title)))) }));
	if (reports.length) out.push({ name: "Reports", folded: true, books: reports.reverse().map(summary((t) => t)) });
	return out;
}

// --- books

/** Chapter title → the newest edition and date at which it was revised. */
function revisedAt(data: BookData): Map<string, { edition: number; date: string }> {
	const map = new Map<string, { edition: number; date: string }>();
	for (const r of data.revisions ?? []) {
		const held = map.get(r.chapter);
		if (!held || r.edition > held.edition) map.set(r.chapter, { edition: r.edition, date: r.date });
	}
	return map;
}

type FullRow = BookRow & { lane: string; family: string; data: string; folded_into: string | null; part_of: string | null };

interface Section {
	key: string;
	title: string;
	body: string;
}

/** A stored text cut into what the reading room calls chapters, each with its place in an address. For a part, under the part's title. */
function sectionsOf(text: string, part?: string): Section[] {
	// The part before the first chapter holds the title and a line of filing details, which the page shows elsewhere.
	const [before = "", ...rest] = text.replace(/\r/g, "").split(/^## /m);
	const preface = before
		.replace(/^# .*$/m, "")
		.split(/\n\s*\n/)
		.filter((p) => p.trim() && !/^(Kind|Subjects|Study type|Inquiry|Date|Written by):/m.test(p.trim()))
		.join("\n\n")
		.trim();
	const raw = rest.map((p) => {
		const nl = p.indexOf("\n");
		return { title: (nl === -1 ? p : p.slice(0, nl)).trim(), body: nl === -1 ? "" : p.slice(nl + 1) };
	});
	if (preface) raw.unshift({ title: "Preface", body: preface });
	const used = new Set<string>();
	return raw.map(({ title, body }) => {
		const base = part ? partKey(part, title) : slug(title);
		let key = base;
		for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
		used.add(key);
		return { key, title, body };
	});
}

/** One stored book's chapters at an edition, without their words. */
function chaptersOf(row: FullRow, at: number, sections: Section[], part?: string): Chapter[] {
	const data = json<BookData>(row.data, {});
	const revised = revisedAt(data);
	return sections.map(({ key, title, body }) => {
		const when = revised.get(title);
		const revise = at === row.edition ? data.needs_revision?.[title] : undefined;
		return {
			key,
			title,
			preview: preview(body),
			facts: new Set(body.match(/F\d{4,}/g) ?? []).size,
			edition: when && when.edition <= at ? when.edition : 1,
			// A book keeps the date it was filed on, whatever its edition.
			date: when && when.edition <= at ? when.date : row.date,
			...(revise ? { revise: String(revise) } : {}),
			...(part ? { part, book: row.id } : {}),
		};
	});
}

const FULL = "SELECT b.*, json_extract(i.statement, '$.shelf') AS shelf FROM books b LEFT JOIN inquiries i ON i.id = b.inquiry";
const NOW = "SELECT b.id, t.text, t.date FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition";

/**
 * A book as an outline: what each chapter is, and the words of one, the chapter opened (by key) or else the first. The
 * others are fetched as they are read, because a book can run to hundreds of pages. A book in parts brings its own
 * chapters and then each part's, under the part's title. A folded book opens as the book it was folded into.
 */
export async function loadBook(env: Env, id: string, edition?: number, open?: string): Promise<Book | null> {
	const [found, bound, current] = await env.DB.batch<unknown>([
		env.DB.prepare(`${FULL} WHERE b.id = ?`).bind(id),
		env.DB.prepare(`${FULL} WHERE b.part_of = ? AND b.folded_into IS NULL ORDER BY b.position, b.id`).bind(id),
		env.DB.prepare(`${NOW} WHERE b.id = ?1 OR (b.part_of = ?1 AND b.folded_into IS NULL)`).bind(id),
	]);
	const row = found!.results[0] as FullRow | undefined;
	if (!row) return null;
	if (row.folded_into && row.folded_into !== id) return loadBook(env, row.folded_into, undefined, open);
	const parts = bound!.results as FullRow[];
	const texts = new Map((current!.results as Array<{ id: string; text: string; date: string }>).map((text) => [text.id, text]));
	const at = !parts.length && edition && edition < row.edition ? edition : row.edition;
	const own = texts.get(id);
	if (!own) return null;
	const held = [
		{ row, at, sections: sectionsOf(at === row.edition ? own.text : await bookText(env, id, at)), part: undefined as string | undefined },
		...parts.flatMap((part) => {
			const text = texts.get(part.id);
			return text ? [{ row: part, at: part.edition, sections: sectionsOf(text.text, part.title), part: part.title }] : [];
		}),
	];
	const sections = held.flatMap((book) => book.sections);
	const shown = sections.find(({ key }) => key === open) ?? sections.find(({ title }) => slug(title) === open) ?? sections[0];
	const html = shown && renderChapter(shown.body, await mediaIn(env, shown.body));
	return {
		id: row.id,
		title: row.title,
		kind: row.kind,
		edition: at,
		date: [own.date, ...parts.map((part) => texts.get(part.id)?.date ?? "")].sort().at(-1)!,
		lane: row.lane,
		family: row.family,
		shelf: row.kind === "report" ? "Reports" : row.shelf || "Other studies",
		...(parts.length
			? { version: parts.reduce((n, p) => n + p.edition, row.edition), parts: parts.map((p) => ({ id: p.id, title: p.title, edition: p.edition })) }
			: {}),
		chapters: held
			.flatMap((book) => chaptersOf(book.row, book.at, book.sections, book.part))
			.map((chapter) => (chapter.key === shown?.key ? { ...chapter, html } : chapter)),
	};
}

/** One chapter's words, from one stored book at one edition, by its key in the book that is open. */
export async function chapterHtml(env: Env, id: string, edition: number, key: string): Promise<string | null> {
	const [row, text] = await Promise.all([
		env.DB.prepare("SELECT title, part_of FROM books WHERE id = ?").bind(id).first<{ title: string; part_of: string | null }>(),
		bookText(env, id, edition).catch((error) => {
			if (error instanceof Refusal) return null;
			throw error;
		}),
	]);
	if (!row || text === null) return null;
	const sections = sectionsOf(text, row.part_of ? row.title : undefined);
	// A page opened before this version of the room asks by title.
	const found = sections.find((section) => section.key === key) ?? sections.find((section) => section.title === key);
	return found ? renderChapter(found.body, await mediaIn(env, found.body)) : null;
}

/** What this reader has read in a book, and in each of its parts, which keep marks of their own. */
export async function marksFor(env: Env, reader: string, book: string): Promise<Marks> {
	const rows = (
		await env.DB.prepare(
			"SELECT m.book, m.chapter, m.edition FROM marks m WHERE m.reader = ? AND (m.book = ? OR m.book IN (SELECT id FROM books WHERE part_of = ?))",
		)
			.bind(reader, book, book)
			.all<{ book: string; chapter: string; edition: number }>()
	).results;
	const all = new Map<string, Marks>();
	for (const r of rows) {
		const m = all.get(r.book) ?? { baseline: 0, chapters: {} };
		if (r.chapter === "") m.baseline = r.edition;
		else m.chapters[r.chapter] = r.edition;
		all.set(r.book, m);
	}
	const marks = all.get(book) ?? { baseline: 0, chapters: {} };
	all.delete(book);
	if (all.size) marks.parts = Object.fromEntries(all);
	return marks;
}

export async function mark(env: Env, reader: string, book: string, chapter: string, edition: number, read: boolean): Promise<void> {
	if (read) {
		await env.DB.prepare(
			"INSERT INTO marks (reader, book, chapter, edition, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (reader, book, chapter) DO UPDATE SET edition = MAX(edition, excluded.edition), at = excluded.at",
		)
			.bind(reader, book, chapter, edition, now())
			.run();
		return;
	}
	// Unread: forget the chapter's mark and lower the baseline below the edition it was revised at.
	await env.DB.batch([
		env.DB.prepare("DELETE FROM marks WHERE reader = ? AND book = ? AND chapter = ?").bind(reader, book, chapter),
		env.DB.prepare("UPDATE marks SET edition = MIN(edition, ?) WHERE reader = ? AND book = ? AND chapter = ''").bind(edition - 1, reader, book),
	]);
}

// --- latest

interface LatestRow {
	book: string;
	title: string;
	chapter: string | null;
	edition: number;
	date: string;
	note: string | null;
	/** For a part's chapter: the whole book, its title and the part's title. */
	whole?: string | null;
	wholeTitle?: string | null;
}

/** The newest chapter revisions and newly filed books across the library, cached until the library next changes. */
async function latestRows(env: Env): Promise<LatestRow[]> {
	// Only what changes a book changes this list. The condition is that of the index events_books, word for word.
	const version =
		(
			await env.DB.prepare("SELECT MAX(seq) AS v FROM events WHERE action IN ('book', 'revise', 'fold', 'unfold', 'attach', 'detach', 'withdraw')").first<{
				v: number;
			}>()
		)?.v ?? 0;
	const cache = (caches as CacheStorage & { default: Cache }).default;
	const key = new Request(`${env.ORIGIN}/__latest/3/${version}`);
	const hit = await cache.match(key).catch(() => undefined);
	if (hit) return hit.json();
	const [revisions, filed] = await Promise.all([
		env.DB.prepare(
			"SELECT b.id AS book, b.title, b.part_of AS whole, w.title AS wholeTitle, json_extract(r.value, '$.chapter') AS chapter, json_extract(r.value, '$.edition') AS edition, json_extract(r.value, '$.date') AS date, coalesce(json_extract(r.value, '$.note'), json_extract(r.value, '$.reason')) AS note FROM books b LEFT JOIN books w ON w.id = b.part_of, json_each(b.data, '$.revisions') r WHERE b.folded_into IS NULL ORDER BY date DESC, edition DESC LIMIT 600",
		).all<LatestRow>(),
		env.DB.prepare(
			"SELECT b.id AS book, b.title, b.kind, NULL AS chapter, 1 AS edition, t.date, substr(CASE WHEN t.pieces IS NULL THEN t.text ELSE (SELECT p.text FROM book_pieces p WHERE p.book_id = t.book_id AND p.sha = json_extract(t.pieces, '$[1]')) END, 1, 4000) AS note FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = 1 WHERE b.folded_into IS NULL AND b.part_of IS NULL ORDER BY b.id DESC LIMIT 60",
		).all<LatestRow & { kind: string }>(),
	]);
	// A newly filed book is shown with the opening of its first chapter.
	const opened = filed.results.map((r) => {
		const first = (r.note ?? "").split(/^## /m)[1] ?? "";
		return { ...r, note: preview(first.slice(first.indexOf("\n") + 1), 180) };
	});
	const seen = new Set<string>();
	const rows = [...revisions.results, ...opened]
		.filter((r) => {
			const k = `${r.book}|${r.chapter ?? ""}`;
			if (seen.has(k)) return false;
			seen.add(k);
			return true;
		})
		.sort((a, b) => b.date.localeCompare(a.date) || b.book.localeCompare(a.book) || b.edition - a.edition)
		.slice(0, 120);
	await cache
		.put(key, new Response(JSON.stringify(rows), { headers: { "Cache-Control": "max-age=86400", "Content-Type": "application/json" } }))
		.catch(() => undefined);
	return rows;
}

export async function latest(env: Env, reader: string): Promise<LatestItem[]> {
	const [rows, marks] = await Promise.all([
		latestRows(env),
		env.DB.prepare("SELECT book, chapter, edition FROM marks WHERE reader = ?").bind(reader).all<{ book: string; chapter: string; edition: number }>(),
	]);
	const read = new Map(marks.results.map((m) => [`${m.book}|${m.chapter}`, m.edition]));
	return rows.map((r) => {
		const baseline = read.get(`${r.book}|`) ?? 0;
		const seen = Math.max(baseline, r.chapter ? (read.get(`${r.book}|${r.chapter}`) ?? 0) : 0);
		return {
			book: r.whole ?? r.book,
			bookTitle: r.wholeTitle ?? r.title,
			edition: r.edition,
			date: r.date,
			note: (r.note ?? "").slice(0, 200),
			fresh: r.chapter ? r.edition > seen : baseline === 0,
			...(r.chapter ? { chapter: r.chapter } : {}),
			...(r.whole && r.chapter ? { key: partKey(r.title, r.chapter), part: r.title } : {}),
		};
	});
}

// --- facts and sources

export async function facts(env: Env, ids: string[]): Promise<Fact[]> {
	// json_each takes the whole list as one bound value, so one query serves any number of ids.
	const wanted = [...new Set(ids)].filter((id) => /^F\d{4,}$/.test(id)).slice(0, 200);
	const rows = (
		await env.DB.prepare("SELECT id, text, status, label, attribution, evidence, date, data FROM facts WHERE id IN (SELECT value FROM json_each(?))")
			.bind(JSON.stringify(wanted))
			.all<FactRow>()
	).results;
	const sourceIds = new Set<string>();
	for (const row of rows) {
		const e = json<Evidence>(row.evidence, {});
		for (const item of [e, ...(e.more ?? [])]) if (item.source) sourceIds.add(item.source);
	}
	const found = sourceIds.size
		? (
				await env.DB.prepare("SELECT id, title, url, captured, status, specimen FROM sources WHERE id IN (SELECT value FROM json_each(?))")
					.bind(JSON.stringify([...sourceIds]))
					.all<SourceRow>()
			).results
		: [];
	const sources = new Map(found.map((s) => [s.id, s]));
	const byId = new Map(rows.map((r) => [r.id, r]));
	return ids.flatMap((id) => {
		const row = byId.get(id);
		if (!row) return [];
		const e = json<Evidence>(row.evidence, {});
		const data = json<FactData>(row.data, {});
		const fact: Fact = {
			id,
			text: row.text,
			status: row.status,
			label: row.label,
			attribution: row.attribution,
			date: row.date,
			returned: returned(data),
			evidence: [],
			...(data.successors?.length ? { successors: data.successors } : {}),
		};
		if (e.kind === "quotation" || e.source) {
			for (const item of [e, ...(e.more ?? [])]) {
				const s = sources.get(item.source ?? "");
				const hidden = !s || s.status === "purged";
				let host = "";
				try {
					host = s ? new URL(s.url).host.replace(/^www\./, "") : "";
				} catch {
					// An address that does not parse is shown without a host.
				}
				fact.evidence.push({
					source: item.source,
					title: s?.title,
					url: s?.url,
					host,
					captured: s?.captured,
					specimen: Boolean(s?.specimen),
					...(hidden ? { hidden: true } : { quote: item.quote }),
				});
			}
		} else if (e.kind === "derivation") fact.derivedFrom = e.facts ?? [];
		else if (e.kind === "observation") fact.searched = `Observed on ${e.date}: ${e.method ?? ""}`;
		else fact.searched = `Looked on ${e.date} and did not find it. Searched: ${e.searched ?? ""}`;
		return [fact];
	});
}

/** The stored copy around a quoted passage. */
export async function excerpt(env: Env, id: string, quote: string): Promise<Excerpt | null> {
	const source = await env.DB.prepare("SELECT status FROM sources WHERE id = ?").bind(id).first<{ status: string }>();
	if (!source || source.status === "purged") return null;
	const text = await sourceText(env, id);
	const at = text.indexOf(quote);
	if (at === -1) return null;
	const cut = (s: string, from: number, to: number): string => s.slice(Math.max(0, from), Math.min(s.length, to));
	let before = cut(text, at - 600, at);
	let after = cut(text, at + quote.length, at + quote.length + 600);
	before = before.replace(/^\S*\s/, at > 600 ? "…" : "");
	after = after.replace(/\s\S*$/, at + quote.length + 600 < text.length ? "…" : "");
	return { before, match: quote, after };
}

// --- search

export async function search(env: Env, query: string): Promise<SearchHit[]> {
	const words = terms(query);
	const every = matchOf(phrases(query), "AND");
	const some = matchOf(words, "OR");
	type Row = { ref: string; part: string; snip: string; title: string; whole: string | null; wholeTitle: string | null };
	let rows: Row[] = [];
	const first = words[0] ?? query.trim();
	let failed = false;
	const sql = (where: string, from = "search_idx s"): string =>
		`SELECT s.ref, s.part, ${passage("s.body", 70, 240)} AS snip, b.title, b.part_of AS whole, w.title AS wholeTitle FROM ${from} JOIN books b ON b.id = s.ref LEFT JOIN books w ON w.id = b.part_of WHERE ${where} AND s.kind = 'book' AND b.folded_into IS NULL`;
	if (words.length) {
		try {
			rows = (
				await env.DB.prepare(`${sql(`search_idx MATCH ? AND ${RANKED}`)} ORDER BY s.rank LIMIT 60`)
					.bind(first, every)
					.all<Row>()
			).results;
			if (rows.length < 5 && some !== every) {
				const more = (
					await env.DB.prepare(`${sql(`search_idx MATCH ? AND ${RANKED}`)} ORDER BY s.rank LIMIT 30`)
						.bind(first, some)
						.all<Row>()
				).results;
				rows.push(...more.filter((m) => !rows.some((r) => r.ref === m.ref && r.part === m.part)));
			}
		} catch {
			failed = true;
		}
	}
	if (!rows.length && !failed && query.trim()) {
		// Too short for the index, so the chapters are read through: by way of search_rows, which knows them from all else.
		const like = `%${query.trim().replace(/[%_]/g, " ")}%`;
		rows = (
			await env.DB.prepare(
				`${sql("r.ref >= 'B' AND r.ref < 'C' AND (s.body LIKE ? OR s.title LIKE ?)", "search_rows r CROSS JOIN search_idx s ON s.rowid = r.row")} LIMIT 40`,
			)
				.bind(query.trim(), like, like)
				.all<Row>()
		).results;
	}
	return rows
		.filter((r) => r.part)
		.map((r) => ({
			book: r.whole ?? r.ref,
			bookTitle: r.wholeTitle ?? r.title,
			chapter: r.part,
			snippet: preview(r.snip.replace(/^\S*\s/, ""), 200),
			...(r.whole ? { key: partKey(r.title, r.part), part: r.title } : {}),
		}));
}
