// Finding media: by words, by meaning, and by collection, kind and tag.
import { type Env, refuse } from "./core";
import { MEDIA_KINDS } from "./file-types";
import { byMeaning } from "./meaning";
import { type MediaRow, tagsOf } from "./media";
import { matchOf, phrases, RANKED, terms } from "./text";

export interface MediaFilter {
	q?: string;
	collection?: string;
	kind?: string;
	tag?: string;
	/** "title" for the order of titles. Otherwise the newest come first, and what a search found by how well it matches. */
	by?: string;
	limit?: number;
	offset?: number;
}

/** Items that match a question, best first: by their words, then by part of a word, then by meaning where few were found. */
async function matching(env: Env, query: string): Promise<string[]> {
	const words = terms(query);
	const found = new Set<string>();
	const add = (rows: Array<{ ref: string }>): void => rows.forEach((row) => void found.add(row.ref));
	const match = async (wanted: string) => {
		const rows = await env.DB.prepare(`SELECT ref FROM search_idx WHERE search_idx MATCH ? AND ${RANKED} AND kind = 'media' ORDER BY rank LIMIT 300`)
			.bind(wanted)
			.all<{ ref: string }>();
		add(rows.results);
	};
	const every = matchOf(phrases(query), "AND");
	const some = matchOf(words, "OR");
	if (words.length) await match(every);
	if (words.length && some !== every && found.size < 8) await match(some);
	const plain = query.replace(/[%_]/g, " ").trim();
	if (!found.size && plain) {
		// By way of search_rows, which finds the entries of media without going through all the others.
		const rows = await env.DB.prepare(
			"SELECT s.ref FROM search_rows r CROSS JOIN search_idx s ON s.rowid = r.row WHERE r.ref >= 'M' AND r.ref < 'N' AND (s.ref = ? OR s.title LIKE ? OR s.body LIKE ?) LIMIT 300",
		)
			.bind(plain.toUpperCase(), `%${plain}%`, `%${plain}%`)
			.all<{ ref: string }>();
		add(rows.results);
	}
	if (found.size < 8 && env.SEARCH && plain) {
		const near = await byMeaning(env.SEARCH, query, ["media"]).catch(() => null);
		add((near?.chunks ?? []).flatMap((chunk) => chunk.item.key.match(/^media-(M\d{4,})\.md$/)?.[1] ?? []).map((ref) => ({ ref })));
	}
	return [...found];
}

export async function findMedia(env: Env, filter: MediaFilter): Promise<{ rows: MediaRow[]; total: number }> {
	const limit = Math.min(filter.limit ?? 100, 300);
	const offset = filter.offset ?? 0;
	const where = ["1 = 1"];
	const binds: unknown[] = [];
	if (filter.collection) {
		where.push("collection = ? COLLATE NOCASE");
		binds.push(filter.collection);
	}
	if (filter.kind) {
		if (!(MEDIA_KINDS as readonly string[]).includes(filter.kind)) refuse(`kind is one of ${MEDIA_KINDS.join(", ")}`);
		where.push("kind = ?");
		binds.push(filter.kind);
	}
	if (filter.tag) {
		where.push("EXISTS (SELECT 1 FROM json_each(tags) WHERE value = ?)");
		binds.push(filter.tag.trim().toLowerCase());
	}
	if (filter.q?.trim()) {
		const ids = await matching(env, filter.q);
		// Nothing else narrows them, so only the page that is shown has to be fetched.
		const page = where.length === 1 ? ids.slice(offset, offset + limit) : ids;
		where.push("id IN (SELECT value FROM json_each(?))");
		binds.push(JSON.stringify(page));
		const place = new Map(ids.map((id, i) => [id, i]));
		const rows = await env.DB.prepare(`SELECT * FROM media WHERE ${where.join(" AND ")}`)
			.bind(...binds)
			.all<MediaRow>();
		const ranked = rows.results.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
		return page === ids ? { rows: ranked.slice(offset, offset + limit), total: ranked.length } : { rows: ranked, total: ids.length };
	}
	const [rows, count] = await Promise.all([
		env.DB.prepare(
			`SELECT * FROM media WHERE ${where.join(" AND ")} ORDER BY ${filter.by === "title" ? "title COLLATE NOCASE, id" : "added DESC, id DESC"} LIMIT ? OFFSET ?`,
		)
			.bind(...binds, limit, offset)
			.all<MediaRow>(),
		env.DB.prepare(`SELECT COUNT(*) AS n FROM media WHERE ${where.join(" AND ")}`)
			.bind(...binds)
			.first<{ n: number }>(),
	]);
	return { rows: rows.results, total: count?.n ?? 0 };
}

export const collections = async (env: Env): Promise<Array<{ name: string; count: number }>> =>
	(
		await env.DB.prepare("SELECT collection AS name, COUNT(*) AS count FROM media WHERE collection != '' GROUP BY collection ORDER BY collection").all<{
			name: string;
			count: number;
		}>()
	).results;

/** The tags in use, in one collection or in all, those on most items first. */
export const tagsIn = async (env: Env, collection = ""): Promise<Array<{ name: string; count: number }>> =>
	(
		await env.DB.prepare(
			"SELECT t.value AS name, COUNT(*) AS count FROM media m, json_each(m.tags) t WHERE ?1 = '' OR m.collection = ?1 COLLATE NOCASE GROUP BY t.value ORDER BY count DESC, name LIMIT 200",
		)
			.bind(collection)
			.all<{ name: string; count: number }>()
	).results;

export function mediaLine(row: MediaRow): string {
	const about = [row.kind, row.collection, tagsOf(row).join(", ")].filter(Boolean).join("; ");
	return `${row.id} [${about}] ${row.title}${row.description ? `: ${row.description.replace(/\s+/g, " ").slice(0, 140)}` : " (no description)"}`;
}

export async function listMedia(env: Env, filter: MediaFilter): Promise<string> {
	const { rows, total } = await findMedia(env, filter);
	const shelves = await collections(env);
	const end = (filter.offset ?? 0) + rows.length;
	return [
		...rows.map(mediaLine),
		`${rows.length} of ${total} shown${end < total ? `; pass offset:${end} for more` : ""}`,
		...(shelves.length ? [`collections: ${shelves.map((shelf) => `${shelf.name} (${shelf.count})`).join(", ")}`] : []),
	].join("\n");
}
