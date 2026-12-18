// Attaching media to chapters: one item may stand under any number of pages, and a page may have any number of items.
import { chapterAt, getBook, type Holder } from "./books";
import { type Env, eventOf, type Lane, need, refuse } from "./core";
import { missingMedia } from "./media";
import { now } from "./text";

export interface AttachArgs {
	ids: string[];
	book: string;
	chapter: string;
	caption?: string;
}

/** seen is the page as it was found a moment ago, which is looked for again only if its book has changed since. */
export async function attach(env: Env, lane: Lane, args: AttachArgs, seen?: Holder): Promise<string> {
	need(lane, "researcher", "owner");
	if (!args.ids.length) refuse("attach needs id or ids: the media to attach");
	const missing = await missingMedia(env, args.ids);
	if (missing.length) refuse(`no media ${missing.join(" ")}`);
	const unchanged = seen && (await getBook(env, seen.book.id))?.edition === seen.book.edition;
	const at = unchanged ? seen : await chapterAt(env, args.book, args.chapter);
	await env.DB.batch([
		...args.ids.map((id) =>
			env.DB.prepare(
				`INSERT INTO attachments (book, chapter, media, position, caption, lane, at)
				 VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(position), 0) + 1 FROM attachments WHERE book = ?1 AND chapter = ?2), ?4, ?5, ?6)
				 ON CONFLICT (book, chapter, media) DO UPDATE SET caption = CASE WHEN ?7 THEN excluded.caption ELSE caption END`,
			).bind(at.book.id, at.chapter, id, args.caption?.trim() ?? "", lane.name, now(), args.caption === undefined ? 0 : 1),
		),
		...args.ids.map((id) => eventOf(env, lane, "attach-media", id, { book: at.book.id, chapter: at.chapter })),
	]);
	return `${args.ids.join(" ")} attached to ${at.book.id}, chapter "${at.chapter}"`;
}

export async function detach(env: Env, lane: Lane, args: AttachArgs): Promise<string> {
	need(lane, "researcher", "owner");
	if (!args.ids.length) refuse("detach needs id or ids: the media to take off the page");
	const at = await chapterAt(env, args.book, args.chapter);
	const gone = await env.DB.prepare("DELETE FROM attachments WHERE book = ? AND chapter = ? AND media IN (SELECT value FROM json_each(?)) RETURNING media")
		.bind(at.book.id, at.chapter, JSON.stringify(args.ids))
		.all<{ media: string }>();
	const ids = gone.results.map((row) => row.media);
	if (!ids.length)
		refuse(
			`${args.ids.join(" ")} is not attached to ${at.book.id}, chapter "${at.chapter}". A picture placed in the chapter's text is taken out by revising the chapter`,
		);
	await env.DB.batch(ids.map((id) => eventOf(env, lane, "detach-media", id, { book: at.book.id, chapter: at.chapter })));
	return `${ids.join(" ")} taken off ${at.book.id}, chapter "${at.chapter}"; still in the library`;
}
