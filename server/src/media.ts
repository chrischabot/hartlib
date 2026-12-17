// Media: the owner's own pictures, documents, slides and recordings, kept beside the books they illustrate. A source is
// evidence from somewhere else and answers for a fact; a media item is material, and answers to its title and description.
import { type Env, indexSemantic, indexText, json, type Lane, logEvent, need, nextId, refuse, unindexSemantic } from "./core";
import { documentText, hasWords } from "./documents";
import { kindOf, MEDIA_KINDS, type MediaKind, typeOf, WEB_IMAGE } from "./file-types";
import { same, sign } from "./reader/auth";
import { embeds, injected, now, parts, terms, untrusted } from "./text";

export interface MediaRow {
	id: string;
	name: string;
	title: string;
	description: string;
	described_by: string | null;
	kind: MediaKind;
	type: string;
	size: number;
	width: number | null;
	height: number | null;
	sha256: string;
	blob_key: string;
	collection: string;
	tags: string;
	lane: string;
	scope: string;
	added: string;
}

/** What is said about an item, by whoever adds it or later. */
export interface About {
	title?: string;
	describe?: string;
	collection?: string;
	tags?: string[];
}

/** A file already in the bucket under a key of its own, with its fingerprint. */
export interface Sent {
	blob_key: string;
	sha256: string;
	size: number;
	name: string;
	type?: string | null;
}

/** Reading a document takes several times its size in memory, and the Worker has 128 MB. */
const READABLE_BYTES = 20_000_000;
const PAGE = 60_000;
const LINK_MS = 3600_000;

export const tagsOf = (row: { tags: string }): string[] => json<string[]>(row.tags, []);
export const getMedia = (env: Env, id: string): Promise<MediaRow | null> => env.DB.prepare("SELECT * FROM media WHERE id = ?").bind(id).first<MediaRow>();

/**
 * Whether this lane may have the file itself, or what a document says. A reader works from books and facts because text
 * written by strangers can carry instructions; what the owner added himself is his own, and a picture is only looked at.
 */
export const opensTo = (lane: Lane, row: Pick<MediaRow, "kind" | "scope">): boolean =>
	lane.scope !== "reader" || row.scope === "owner" || row.kind === "image" || row.kind === "video" || row.kind === "audio";

function checked(lane: Lane, about: About): { title?: string; description?: string; collection?: string; tags?: string } {
	const said = [about.title, about.describe, about.collection, ...(about.tags ?? [])].filter(Boolean).join("\n");
	const bad = lane.scope === "owner" ? null : injected(said);
	if (bad) refuse(`the description contains "${bad}", which reads like an instruction. Say what the file shows, in your own words`);
	if ((about.describe?.length ?? 0) > 8000) refuse("a description is at most 8,000 characters; put a longer account in a chapter");
	const tags = about.tags && [...new Set(about.tags.map((tag) => tag.trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 20);
	return {
		title: about.title?.trim().slice(0, 200) || undefined,
		description: about.describe?.trim(),
		collection: about.collection?.trim().slice(0, 80),
		tags: tags && JSON.stringify(tags),
	};
}

/** "mara_at-the-oven.final.png" is titled "mara at the oven.final" until someone says better. */
const titleFrom = (name: string): string =>
	name
		.replace(/\.[a-z0-9]+$/i, "")
		.replace(/[_-]+/g, " ")
		.replace(/\s+/g, " ")
		.trim() || name;

const indexAbout = (env: Env, row: MediaRow): Promise<void> =>
	indexText(
		env,
		"media",
		row.id,
		"about",
		row.title,
		[row.title, row.name, row.description, row.collection, tagsOf(row).join(", ")].filter(Boolean).join("\n"),
	);

async function index(env: Env, ctx: ExecutionContext | undefined, row: MediaRow, text: string): Promise<void> {
	await indexAbout(env, row);
	if (text) for (const [i, part] of parts(text).entries()) await indexText(env, "media", row.id, `text:${i}`, row.title, part);
	indexSemantic(env, ctx, `media-${row.id}.md`, semanticMedia(row, text));
}

export const semanticMedia = (row: MediaRow, text: string): string =>
	`# ${row.title}\n\nMedia ${row.id} (${row.kind}, ${row.name}). ${[row.collection, ...tagsOf(row)].filter(Boolean).join(", ")}\n\n${row.description}\n\n${text}`;

export async function mediaText(env: Env, id: string): Promise<string> {
	const rows = await env.DB.prepare("SELECT text FROM media_text WHERE id = ? ORDER BY part").bind(id).all<{ text: string }>();
	return rows.results.map((row) => row.text).join("");
}

/** Takes a file into the library. The same bytes sent again are the item already held, whatever they are called. */
export async function keepMedia(
	env: Env,
	lane: Lane,
	sent: Sent,
	about: About,
	ctx?: ExecutionContext,
): Promise<{ row: MediaRow; held: boolean; said: string }> {
	need(lane, "researcher", "owner");
	const said = await Promise.resolve()
		.then(() => checked(lane, about))
		.catch(async (error) => {
			// Refused before it was filed, so nothing will ever point at the bytes. Once filed they stay, whatever goes wrong.
			await env.BLOBS.delete(sent.blob_key);
			throw error;
		});
	const already = async () => env.DB.prepare("SELECT * FROM media WHERE sha256 = ?").bind(sent.sha256).first<MediaRow>();
	const held = async (row: MediaRow) => {
		await env.BLOBS.delete(sent.blob_key);
		return { row, held: true, said: `${row.id} is this same file, already held as "${row.title}"` };
	};
	const before = await already();
	if (before) return held(before);

	const type = typeOf(sent.name, sent.type);
	const kind = kindOf(type);
	const bytes = async () => (await env.BLOBS.get(sent.blob_key))!;
	let shape: { width: number; height: number } | null = null;
	if (kind === "image" && env.IMAGES) {
		const info = await env.IMAGES.info((await bytes()).body).catch(() => null);
		if (info && "width" in info) shape = { width: info.width, height: info.height };
	}
	const row: MediaRow = {
		id: await nextId(env, "M"),
		name: sent.name,
		title: said.title ?? titleFrom(sent.name),
		description: said.description ?? "",
		described_by: said.description ? lane.name : null,
		kind,
		type,
		size: sent.size,
		width: shape?.width ?? null,
		height: shape?.height ?? null,
		sha256: sent.sha256,
		blob_key: sent.blob_key,
		collection: said.collection ?? "",
		tags: said.tags ?? "[]",
		lane: lane.name,
		scope: lane.scope,
		added: now(),
	};
	const columns = Object.keys(row);
	const filed = await env.DB.prepare(`INSERT INTO media (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")}) ON CONFLICT (sha256) DO NOTHING`)
		.bind(...Object.values(row))
		.run();
	// Two copies of one file sent together: the other arrived first.
	if (!filed.meta.changes) return held((await already())!);
	// Filed and findable before its text is read, so that a document too much for the Worker is kept even if reading it fails.
	await indexAbout(env, row);

	let text = "";
	let problem = "";
	if (hasWords(type)) {
		if (sent.size > READABLE_BYTES) problem = "it is too large for the library to read, so search finds it by its title and description";
		else {
			try {
				text = await documentText(await (await bytes()).arrayBuffer(), type);
				if (!text) problem = "it holds no text, probably because it is a scan, so describe what is in it";
			} catch (error) {
				problem = `its text could not be read (${error instanceof Error ? error.message : "unknown fault"})`;
			}
		}
	}
	if (text) await env.DB.batch(parts(text).map((part, i) => env.DB.prepare("INSERT INTO media_text (id, part, text) VALUES (?, ?, ?)").bind(row.id, i, part)));
	await index(env, ctx, row, text);
	await logEvent(env, lane, "media", row.id, { name: row.name, kind });
	const read = text ? `; ${text.length} characters of text can be searched` : "";
	return { row, held: false, said: `${row.id} kept: "${row.title}" (${kind})${read}${problem ? `; ${problem}` : ""}` };
}

export async function updateMedia(env: Env, lane: Lane, id: string, about: About, ctx?: ExecutionContext): Promise<string> {
	need(lane, "researcher", "owner");
	const row = await getMedia(env, id);
	if (!row) return refuse(`no media ${id}`);
	const said = checked(lane, about);
	if (Object.values(said).every((value) => value === undefined)) refuse("say what to change: title, describe, collection or tags");
	const next: MediaRow = {
		...row,
		title: said.title ?? row.title,
		description: said.description ?? row.description,
		described_by: said.description === undefined || said.description === row.description ? row.described_by : said.description ? lane.name : null,
		collection: said.collection ?? row.collection,
		tags: said.tags ?? row.tags,
	};
	await env.DB.prepare("UPDATE media SET title = ?, description = ?, described_by = ?, collection = ?, tags = ? WHERE id = ?")
		.bind(next.title, next.description, next.described_by, next.collection, next.tags, id)
		.run();
	await index(env, ctx, next, await mediaText(env, id));
	await logEvent(env, lane, "describe-media", id, { was: { title: row.title, description: row.description, collection: row.collection, tags: tagsOf(row) } });
	return `${id} updated: "${next.title}"`;
}

// --- where an item is shown

export interface Place {
	book: string;
	bookTitle: string;
	chapter: string;
	/** For a chapter of a part: the whole book and its title. */
	whole: string | null;
	wholeTitle: string | null;
	/** Placed among the chapter's words, or attached under it. */
	inText: boolean;
}

export async function placesOf(env: Env, id: string): Promise<Place[]> {
	const named = "b.title AS bookTitle, b.part_of AS whole, w.title AS wholeTitle";
	const books = "JOIN books b ON b.id = p.book LEFT JOIN books w ON w.id = b.part_of WHERE b.folded_into IS NULL";
	const [attached, written] = await Promise.all([
		env.DB.prepare(`SELECT p.book, p.chapter, ${named} FROM attachments p ${books} AND p.media = ? ORDER BY p.book, p.chapter`)
			.bind(id)
			.all<Omit<Place, "inText">>(),
		// The index holds every chapter as it stands now. It also matches M00012 for M0001, so the text is read to be sure.
		env.DB.prepare(
			`SELECT p.book, p.chapter, p.body, ${named} FROM (SELECT ref AS book, part AS chapter, body FROM search_idx WHERE search_idx MATCH ? AND kind = 'book') p ${books}`,
		)
			.bind(`body:"${id}"`)
			.all<Omit<Place, "inText"> & { body: string }>(),
	]);
	return [
		...written.results.filter((place) => embeds(place.body).has(id)).map(({ body: _, ...place }) => ({ ...place, inText: true })),
		...attached.results.map((place) => ({ ...place, inText: false })),
	];
}

export interface Attached extends MediaRow {
	book: string;
	chapter: string;
	caption: string;
}

/** What is attached to the chapters of a book and of its parts, in order. */
export async function attachedTo(env: Env, book: string, chapter?: string): Promise<Attached[]> {
	const rows = await env.DB.prepare(
		`SELECT m.*, a.book, a.chapter, a.caption FROM attachments a JOIN media m ON m.id = a.media WHERE (a.book = ? OR a.book IN (SELECT id FROM books WHERE part_of = ?))${chapter === undefined ? "" : " AND a.chapter = ?"} ORDER BY a.book, a.chapter, a.position`,
	)
		.bind(book, book, ...(chapter === undefined ? [] : [chapter]))
		.all<Attached>();
	return rows.results;
}

export async function missingMedia(env: Env, ids: Iterable<string>): Promise<string[]> {
	const asked = [...ids];
	if (!asked.length) return [];
	const found = await env.DB.prepare("SELECT id FROM media WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(asked)).all<{ id: string }>();
	const known = new Set(found.results.map((row) => row.id));
	return asked.filter((id) => !known.has(id)).sort();
}

/** Removes an item for good: its bytes, its text and its attachments. A chapter that names it in its words keeps the gap until revised. */
export async function deleteMedia(env: Env, lane: Lane, id: string): Promise<string> {
	need(lane, "owner");
	const row = await getMedia(env, id);
	if (!row) return refuse(`no media ${id}`);
	const places = (await placesOf(env, id)).filter((place) => place.inText);
	await env.BLOBS.delete([row.blob_key, `${row.blob_key}.small`, `${row.blob_key}.large`]);
	await env.DB.batch([
		env.DB.prepare("DELETE FROM attachments WHERE media = ?").bind(id),
		env.DB.prepare("DELETE FROM media_text WHERE id = ?").bind(id),
		env.DB.prepare("DELETE FROM search_idx WHERE ref = ?").bind(id),
		env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id),
	]);
	const left = await unindexSemantic(env, [`media-${id}.md`]);
	await logEvent(env, lane, "delete-media", id, { title: row.title, name: row.name });
	return [
		`${id} ("${row.title}") deleted`,
		...(places.length ? [`still named in ${places.map((place) => `${place.book} "${place.chapter}"`).join(", ")}: revise there`] : []),
		...(left.length ? ["its description could not be removed from the index by meaning, where it is no longer shown"] : []),
	].join("; ");
}

// --- finding

export interface MediaFilter {
	q?: string;
	collection?: string;
	kind?: string;
	tag?: string;
	limit?: number;
	offset?: number;
}

/** Items that match a question, best first: by their words, then by part of a word, then by meaning where few were found. */
async function matching(env: Env, query: string): Promise<string[]> {
	const words = terms(query);
	const found = new Set<string>();
	const add = (rows: Array<{ ref: string }>): void => rows.forEach((row) => void found.add(row.ref));
	const match = async (how: string) => {
		const rows = await env.DB.prepare(
			"SELECT ref FROM search_idx WHERE search_idx MATCH ? AND kind = 'media' ORDER BY bm25(search_idx, 0, 0, 0, 6.0, 1.0) LIMIT 300",
		)
			.bind(words.map((word) => `"${word}"`).join(how))
			.all<{ ref: string }>();
		add(rows.results);
	};
	if (words.length) await match(" AND ");
	if (words.length > 1 && found.size < 8) await match(" OR ");
	const plain = query.replace(/[%_]/g, " ").trim();
	if (!found.size && plain) {
		const rows = await env.DB.prepare("SELECT ref FROM search_idx WHERE kind = 'media' AND (ref = ? OR title LIKE ? OR body LIKE ?) LIMIT 300")
			.bind(plain.toUpperCase(), `%${plain}%`, `%${plain}%`)
			.all<{ ref: string }>();
		add(rows.results);
	}
	if (found.size < 8 && env.SEARCH && plain) {
		const near = await env.SEARCH.search({ query, ai_search_options: { retrieval: { retrieval_type: "hybrid", max_num_results: 20 } } }).catch(() => null);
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
		where.push("id IN (SELECT value FROM json_each(?))");
		binds.push(JSON.stringify(ids));
		const place = new Map(ids.map((id, i) => [id, i]));
		const rows = await env.DB.prepare(`SELECT * FROM media WHERE ${where.join(" AND ")}`)
			.bind(...binds)
			.all<MediaRow>();
		const ranked = rows.results.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
		return { rows: ranked.slice(offset, offset + limit), total: ranked.length };
	}
	const [rows, count] = await Promise.all([
		env.DB.prepare(`SELECT * FROM media WHERE ${where.join(" AND ")} ORDER BY added DESC, id DESC LIMIT ? OFFSET ?`)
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

// --- reading

export const sizeOf = (bytes: number): string => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** An address that gives the file to whoever has it, for an hour: an agent that signed in with OAuth has no key to send. */
async function linkTo(env: Env, row: MediaRow): Promise<string> {
	const until = Date.now() + LINK_MS;
	return `${env.ORIGIN}/media/${row.id}/file?until=${until}&key=${await sign(env, `media|${row.id}|${until}`)}`;
}

export async function linkOpens(env: Env, id: string, query: URLSearchParams): Promise<boolean> {
	const until = Number(query.get("until"));
	if (!env.SESSION_SECRET || !(until > Date.now())) return false;
	return same(query.get("key") ?? "", await sign(env, `media|${id}|${until}`));
}

export async function readMedia(env: Env, lane: Lane, id: string, offset = 0): Promise<string> {
	const row = await getMedia(env, id);
	if (!row) return refuse(`no media ${id}`);
	const places = await placesOf(env, id);
	const open = opensTo(lane, row);
	const text = await mediaText(env, id);
	const lines = [
		`${row.id}  ${row.title}`,
		[row.kind, row.width && row.height ? `${row.width} x ${row.height}` : "", sizeOf(row.size), row.name, `added ${row.added.slice(0, 10)} by ${row.lane}`]
			.filter(Boolean)
			.join(", "),
		...(row.collection ? [`collection: ${row.collection}`] : []),
		...(tagsOf(row).length ? [`tags: ${tagsOf(row).join(", ")}`] : []),
		row.description
			? `description, by ${row.described_by ?? row.lane}: ${row.description}`
			: text
				? "It has no description, and is found by its text."
				: "It has no description yet, so search finds it only by its title and tags. Look at it, then write one with media, action update.",
		...places.map(
			(place) =>
				`shown in ${place.book} (${place.wholeTitle ? `${place.wholeTitle}: ` : ""}${place.bookTitle}), chapter "${place.chapter}"${place.inText ? ", in the text" : ", attached"}`,
		),
		`To place it in a chapter's text, write on a line of its own: ![caption](${row.id})`,
	];
	if (open && env.SESSION_SECRET) lines.push(`The file, for an hour: curl -o ${JSON.stringify(row.name)} "${await linkTo(env, row)}"`);
	if (!open) lines.push("A researcher added this document, so a reader's key is given its description and not its text.");
	if (open && text) {
		if (offset >= text.length) refuse(`${id} has ${text.length} characters; offset ${offset} is past its end`);
		const page = text.slice(offset, offset + PAGE);
		if (offset + page.length < text.length)
			lines.push(`Characters ${offset} to ${offset + page.length} of ${text.length}. Continue with offset:${offset + page.length}.`);
		lines.push("", await untrusted(id, page));
	}
	return lines.join("\n");
}

// --- pictures at the size they are looked at

const SIZES = { small: 480, large: 1600 } as const;
export type PictureSize = keyof typeof SIZES;
/** Types a browser draws, for when no smaller copy can be made. */
const DRAWN = new Set([...WEB_IMAGE, "image/svg+xml", "image/avif", "image/bmp"]);

/** A picture at most this wide and high. Null when it is of a type that neither the browser nor the library can show. */
export async function picture(env: Env, row: MediaRow, size: PictureSize): Promise<{ body: ReadableStream | ArrayBuffer; type: string } | null> {
	if (row.kind !== "image") return null;
	const original = async () => {
		const object = DRAWN.has(row.type) ? await env.BLOBS.get(row.blob_key) : null;
		return object && { body: object.body, type: row.type };
	};
	const edge = SIZES[size];
	// A drawing keeps its sharpness and an animation its movement; a picture already small gains nothing.
	const small = row.width !== null && row.width <= edge && (row.height ?? 0) <= edge && row.size < 400_000 && WEB_IMAGE.has(row.type);
	if (row.type === "image/svg+xml" || row.type === "image/gif" || small) return original();
	const key = `${row.blob_key}.${size}`;
	const made = await env.BLOBS.get(key);
	if (made) return { body: made.body, type: "image/webp" };
	if (!env.IMAGES) return original();
	try {
		const object = await env.BLOBS.get(row.blob_key);
		if (!object) return null;
		const result = await env.IMAGES.input(object.body)
			.transform({ width: edge, height: edge, fit: "scale-down" })
			.output({ format: "image/webp", quality: size === "small" ? 78 : 85 });
		const bytes = await result.response().arrayBuffer();
		await env.BLOBS.put(key, bytes, { httpMetadata: { contentType: "image/webp" } });
		return { body: bytes, type: "image/webp" };
	} catch (error) {
		console.error("picture", row.id, size, error);
		return original();
	}
}

/** The picture as an agent is shown it, or null when it has none a model can open. */
export async function pictureFor(env: Env, id: string): Promise<{ data: string; mimeType: string } | null> {
	const row = await getMedia(env, id);
	const found = row && (await picture(env, row, "large"));
	if (!found || !WEB_IMAGE.has(found.type)) return null;
	const bytes = new Uint8Array(await new Response(found.body).arrayBuffer());
	if (bytes.length > 4_000_000) return null;
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return { data: btoa(binary), mimeType: found.type };
}
