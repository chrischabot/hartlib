// What the reading room shows of the media: the list, one item with what it says and where it stands, and what is
// attached to a book's chapters.
import { partKey, slug } from "../../web/route";
import type { Attached, MediaDetail, MediaItem, MediaPage } from "../../web/types";
import type { Env, Lane } from "../core";
import { gridRows, hasWords, table } from "../documents";
import { isPlainText, PDF, WEB_IMAGE } from "../file-types";
import { attachedTo, getMedia, type MediaRow, mediaText, opensTo, placesOf, sizeOf, tagsOf } from "../media";
import { collections, findMedia, type MediaFilter, tagsIn } from "../media-find";
import { embeds } from "../text";
import { type Media, renderChapter } from "./markdown";

const PAGE = 120;
/** A longer document is opened in full as its own file. */
const SHOWN = 150_000;
/** Data files laid out in rows and columns, and what stands between their cells. */
const GRIDS: Record<string, string> = { "text/csv": ",", "text/tab-separated-values": "\t" };
const ROWS = 200;

/** The first rows of a data file as a table. */
function sheet(text: string, between: string): string {
	const rows = gridRows(text, between, ROWS + 2);
	return `${table(rows.slice(0, ROWS + 1))}${rows.length > ROWS + 1 ? `\n\nThese are the first ${ROWS} rows. Download the file for the rest.` : ""}`;
}

const item = (row: MediaRow): MediaItem => ({
	id: row.id,
	title: row.title,
	description: row.description,
	kind: row.kind,
	name: row.name,
	...(row.width && row.height ? { width: row.width, height: row.height } : {}),
	// A type nothing here can open, such as TIFF, has a shape only when a smaller copy can be made of it.
	picture: row.kind === "image" && (row.width !== null || WEB_IMAGE.has(row.type) || row.type === "image/svg+xml"),
});

/** The media that a text places, for the renderer. */
export async function mediaIn(env: Env, text: string): Promise<Media> {
	const ids = [...embeds(text)];
	if (!ids.length) return new Map();
	const rows = await env.DB.prepare("SELECT id, kind, type, name, width, height FROM media WHERE id IN (SELECT value FROM json_each(?))")
		.bind(JSON.stringify(ids))
		.all<MediaRow>();
	return new Map(rows.results.map((row) => [row.id, row]));
}

/** A strip stands beside a search and offers nothing to narrow it by, so what there is to choose from is not gathered. */
export async function mediaPage(env: Env, filter: MediaFilter, strip = false): Promise<MediaPage> {
	const [{ rows, total }, shelves, tags] = await Promise.all([
		findMedia(env, { limit: PAGE, ...filter }),
		strip ? [] : collections(env),
		strip ? [] : tagsIn(env, filter.collection),
	]);
	return { items: rows.map(item), total, collections: shelves, tags };
}

export async function mediaDetail(env: Env, lane: Lane, id: string): Promise<MediaDetail | null> {
	const row = await getMedia(env, id);
	if (!row) return null;
	const reads = opensTo(lane, row) && row.type !== PDF;
	const [places, text] = await Promise.all([placesOf(env, id), hasWords(row.type) ? mediaText(env, id) : ""]);
	const shown = !reads ? "" : text.length > SHOWN ? `${text.slice(0, SHOWN)}\n\nThe rest is in the file.` : text;
	const grid = GRIDS[row.type];
	// Markdown and what was read out of an Office file are set as prose; any other text keeps its own lines.
	const prose = !isPlainText(row.type) || row.type === "text/markdown" || row.type === "text/html";
	return {
		...item(row),
		type: row.type,
		size: sizeOf(row.size),
		collection: row.collection,
		tags: tagsOf(row),
		added: row.added.slice(0, 10),
		lane: row.lane,
		read: text !== "",
		...(shown && grid
			? { html: renderChapter(sheet(shown, grid)) }
			: shown
				? { html: renderChapter(prose ? shown : `\`\`\`\n${shown.replace(/^\s*```/gm, "'''")}\n\`\`\``) }
				: {}),
		places: places.map((place) => ({
			book: place.whole ?? place.book,
			holder: place.book,
			bookTitle: place.wholeTitle ? `${place.wholeTitle}: ${place.bookTitle}` : place.bookTitle,
			chapter: place.chapter,
			key: place.whole ? partKey(place.bookTitle, place.chapter) : slug(place.chapter),
			inText: place.inText,
		})),
	};
}

export async function attachments(env: Env, book: string): Promise<Attached> {
	const out: Attached = {};
	for (const row of await attachedTo(env, book)) {
		const key = `${row.book}/${row.chapter}`;
		out[key] = [...(out[key] ?? []), { ...item(row), ...(row.caption ? { caption: row.caption } : {}) }];
	}
	return out;
}
