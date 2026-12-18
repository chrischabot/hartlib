// Addresses in the reading room. The first segment names the list in the middle column; the rest names
// what the reading pane shows, so a chapter opened from Latest or from a search keeps that list beside it.
//   /                         Latest
//   /shelves                  on a phone, the shelves; elsewhere the same as /
//   /latest/B0058/<chapter>   Latest, reading a chapter
//   /b/B0058                  a book's chapters
//   /b/B0058/<chapter>        a book's chapters, reading one
//   /search?q=…               search results
//   /search/B0058/<chapter>?q=…
//   /media?q=…&in=…&type=…    pictures and files, narrowed by words, collection and kind, by tag=… too, in the order by=title
//   /media/M0001?…            one of them, open beside the same list
import type { MediaRef, Route } from "./types";

const BOOK = /^B\d{4,}$/;
const MEDIA = /^M\d{4,}$/;

export function parseRoute(pathname: string, search: string): Route | null {
	let parts: string[];
	try {
		parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
	} catch {
		return null;
	}
	const params = new URLSearchParams(search);
	const said = (name: string): string => params.get(name)?.trim() ?? "";
	const q = said("q");
	if (!parts.length) return { list: { kind: "latest" } };
	if (parts.length === 1 && parts[0] === "shelves") return { list: { kind: "latest" }, top: true };
	if (parts[0] === "media") {
		if (parts.length > 2 || (parts[1] !== undefined && !MEDIA.test(parts[1]))) return null;
		const [tag, by] = [said("tag"), said("by")];
		return {
			list: { kind: "media", q, in: said("in"), type: said("type"), ...(tag ? { tag } : {}), ...(by === "title" ? { by } : {}) },
			...(parts[1] ? { media: parts[1] } : {}),
		};
	}
	const [head, book, chapter, extra] = parts;
	if (extra !== undefined || (book !== undefined && !BOOK.test(book))) return null;
	if (head === "b" && book) return { list: { kind: "book", id: book }, book, chapter };
	if (head === "latest") return { list: { kind: "latest" }, book, chapter };
	if (head === "search") return { list: { kind: "search", q }, book, chapter };
	return null;
}

/** What a media list asks for, as an address writes it. */
export const mediaQuery = ({ q, in: collection, type, tag = "", by = "" }: MediaRef): string =>
	new URLSearchParams(Object.entries({ q, in: collection, type, tag, by }).filter(([, value]) => value)).toString();

export function routeHref(route: Route): string {
	if (route.top) return "/shelves";
	if (route.list.kind === "media") {
		const asked = mediaQuery(route.list);
		return `/media${route.media ? `/${route.media}` : ""}${asked ? `?${asked}` : ""}`;
	}
	const tail = route.book ? `/${route.book}${route.chapter ? `/${encodeURIComponent(route.chapter)}` : ""}` : "";
	if (route.list.kind === "book") return `/b/${route.list.id}${route.chapter ? `/${encodeURIComponent(route.chapter)}` : ""}`;
	if (route.list.kind === "search") return `/search${tail}?q=${encodeURIComponent(route.list.q)}`;
	return tail ? `/latest${tail}` : "/";
}

/** A part's chapter inside the whole book: the part's title and the chapter's, so that chapters with one heading stay distinct. */
export const partKey = (part: string, chapter: string): string => `${slug(part)}--${slug(chapter)}`;

/** A chapter's address segment: its title in lower case, letters and digits joined by hyphens. */
export function slug(title: string): string {
	return (
		title
			.normalize("NFKD")
			.replace(/[̀-ͯ]/g, "")
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "")
			.slice(0, 80) || "chapter"
	);
}
