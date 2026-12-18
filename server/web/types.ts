// The shapes the reading room's Worker hands its React app, shared by both sides.

export interface BookSummary {
	id: string;
	title: string;
	/** The title as the sidebar shows it, with words its shelf repeats on every book taken off. */
	short: string;
	kind: string;
	edition: number;
	date: string;
	/** New editions since the reader last opened it. */
	fresh: boolean;
	/** For a book in parts: a number that grows with every edition of every part, for cache addresses. */
	version?: number;
}

export interface Shelf {
	name: string;
	books: BookSummary[];
	/** Old reports not yet folded into their books start collapsed. */
	folded?: boolean;
}

export interface Chapter {
	key: string;
	title: string;
	preview: string;
	/** The edition and date at which this chapter last changed. */
	edition: number;
	date: string;
	/** Rendered HTML. Absent in the boot payload for every chapter but the open one. */
	html?: string;
	facts: number;
	revise?: string;
	/** For a chapter of a part: the part's title and the stored book that holds it, whose edition and marks apply. */
	part?: string;
	book?: string;
}

export interface Book {
	id: string;
	title: string;
	kind: string;
	edition: number;
	date: string;
	lane: string;
	family: string;
	shelf: string;
	verdict?: { result: string; edition: number; lane: string };
	/** For a book in parts: its version and its parts in order. */
	version?: number;
	parts?: Array<{ id: string; title: string; edition: number }>;
	chapters: Chapter[];
	/** True when every chapter carries its html. */
	complete: boolean;
}

/** What this reader has read in one book: the baseline edition and the edition at which each chapter was read. */
export interface Marks {
	baseline: number;
	chapters: Record<string, number>;
	/** For a book in parts: each part's own marks. */
	parts?: Record<string, Marks>;
}

export interface LatestItem {
	book: string;
	bookTitle: string;
	/** Absent for a newly filed book: the row opens the book itself. */
	chapter?: string;
	edition: number;
	date: string;
	note: string;
	fresh: boolean;
	/** For a part's chapter: its key inside the whole book, and the part's title. */
	key?: string;
	part?: string;
}

export interface SearchHit {
	book: string;
	bookTitle: string;
	chapter: string;
	snippet: string;
	key?: string;
	part?: string;
}

/** A picture, document or other file, as a list shows it. */
export interface MediaItem {
	id: string;
	title: string;
	description: string;
	kind: string;
	name: string;
	width?: number;
	height?: number;
	/** Whether /media/<id>/small is a picture. */
	picture: boolean;
	/** Set on an item attached to a chapter: what it is there to show. */
	caption?: string;
}

export interface MediaPage {
	items: MediaItem[];
	total: number;
	collections: Array<{ name: string; count: number }>;
	/** Those in use in the collection being looked at. */
	tags: Array<{ name: string; count: number }>;
}

/** One item opened: everything known about it, and where it is shown. */
export interface MediaDetail extends MediaItem {
	type: string;
	size: string;
	collection: string;
	tags: string[];
	added: string;
	lane: string;
	/** Whether search looks through what it says, as well as what is said about it. */
	read: boolean;
	/** What a document says, rendered. Absent for a PDF, which the browser shows itself. */
	html?: string;
	places: MediaPlace[];
}

interface MediaPlace {
	/** The book that is opened, and the stored book that holds the chapter when that is one of its parts. */
	book: string;
	holder: string;
	bookTitle: string;
	chapter: string;
	key: string;
	inText: boolean;
}

/** What is attached under each chapter of a book: the stored book's id and the chapter's title, joined by a slash. */
export type Attached = Record<string, MediaItem[]>;

interface FactEvidence {
	source?: string;
	title?: string;
	url?: string;
	host?: string;
	captured?: string;
	quote?: string;
	hidden?: boolean;
	specimen?: boolean;
}

export interface Fact {
	id: string;
	text: string;
	status: string;
	label: string;
	attribution: string;
	returned: boolean;
	date: string;
	evidence: FactEvidence[];
	/** For a derivation: the facts it rests on. For an absence: what was searched. */
	derivedFrom?: string[];
	searched?: string;
	successors?: string[];
}

export interface Excerpt {
	before: string;
	match: string;
	after: string;
}

/** Which list the middle column shows, and what the reading pane shows. */
export type ListRef = { kind: "latest" } | { kind: "book"; id: string } | { kind: "search"; q: string } | MediaRef;
export interface MediaRef {
	kind: "media";
	q: string;
	/** Only this collection, and only this kind of file. Empty for all. */
	in: string;
	type: string;
	/** Only what carries this tag. */
	tag?: string;
	/** "title" for the order of titles. Without it the newest come first. */
	by?: string;
}

export interface Route {
	list: ListRef;
	/** On a phone, the shelves themselves rather than a list. A wider screen always shows them. */
	top?: boolean;
	book?: string;
	chapter?: string;
	/** A media item, open in place of a chapter. */
	media?: string;
}

export interface Boot {
	reader: string;
	/** What this reader may do: a reader looks, a researcher also adds and attaches media, the owner also deletes. */
	scope: "reader" | "researcher" | "owner";
	/** The server's date, so that dates read the same before and after the page wakes up. */
	today: string;
	/** The version of the server's renderer, part of every cached book address. */
	render: string;
	shelves: Shelf[];
	route: Route;
	latest?: LatestItem[];
	book?: Book;
	marks?: Marks;
	hits?: SearchHit[];
	attached?: Attached;
	/** The first page of the media list, or the media a search found. */
	media?: MediaPage;
	item?: MediaDetail;
}
