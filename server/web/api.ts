// The reading room's calls to its Worker, with the caches that make a second look instant.
import type { Attached, Book, Chapter, Excerpt, Fact, LatestItem, Marks, MediaDetail, MediaPage, SearchHit } from "./types";

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
	const response = await fetch(path, { signal, credentials: "same-origin", headers: { Accept: "application/json" } });
	if (response.status === 401) {
		location.assign(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`);
		throw new Error("signed out");
	}
	if (!response.ok) throw new Error(`${response.status} ${path}`);
	return response.json() as Promise<T>;
}

async function post<T>(path: string, body: unknown): Promise<T> {
	const response = await fetch(path, {
		method: "POST",
		credentials: "same-origin",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!response.ok) throw new Error(`${response.status} ${path}`);
	return response.json() as Promise<T>;
}

const books = new Map<string, Promise<Book>>();
let render = "";
/** The server renderer's version, which every cached chapter's address carries. */
export function setRender(version: string): void {
	render = version;
}
const facts = new Map<string, Fact>();

/** A book's outline at one edition, with the words of the chapter that is wanted first. Asked for once, however many point at it. */
export function loadBook(id: string, edition: number, open = ""): Promise<Book> {
	const key = `${id}/${edition}`;
	let pending = books.get(key);
	if (!pending) {
		pending = get<Book>(`/api/book/${id}/${edition}?c=${encodeURIComponent(open)}`);
		pending.catch(() => books.delete(key));
		books.set(key, pending);
	}
	return pending;
}

const html = new Map<string, Promise<string>>();
/** The words of a chapter, from the stored book that holds it. Those of an edition never change, so the browser keeps them too. */
export function loadChapter(book: Book, chapter: Chapter): Promise<string> {
	const id = chapter.book ?? book.id;
	const edition = chapter.book ? (book.parts?.find((part) => part.id === id)?.edition ?? 0) : book.edition;
	const key = `${id}/${edition}/${chapter.key}`;
	let pending = html.get(key);
	if (!pending) {
		pending = get<{ html: string }>(`/api/html/${id}/${edition}?c=${encodeURIComponent(chapter.key)}&r=${render}`).then((r) => r.html);
		pending.catch(() => html.delete(key));
		html.set(key, pending);
	}
	return pending;
}

export const loadMarks = (id: string): Promise<Marks> => get<Marks>(`/api/marks/${id}`);
export const saveMark = (book: string, chapter: string, edition: number, read: boolean): Promise<{ ok: true }> =>
	post("/api/marks", { book, chapter, edition, read });
export const loadLatest = (): Promise<LatestItem[]> => get<LatestItem[]>("/api/latest");
export const searchLibrary = (q: string, signal: AbortSignal): Promise<SearchHit[]> => get<SearchHit[]>(`/api/search?q=${encodeURIComponent(q)}`, signal);
export const loadExcerpt = (source: string, quote: string): Promise<Excerpt | null> => post("/api/excerpt", { source, quote });

export const cachedFact = (id: string): Fact | undefined => facts.get(id);

const inFlight = new Map<string, Promise<void>>();

/** Facts by id, fetching only those not already held. */
export async function loadFacts(ids: string[]): Promise<Fact[]> {
	const missing = ids.filter((id) => !facts.has(id) && !inFlight.has(id));
	if (missing.length) {
		for (let i = 0; i < missing.length; i += 150) {
			const part = missing.slice(i, i + 150);
			const pending = get<Fact[]>(`/api/facts?ids=${part.join(",")}`)
				.then((list) => {
					for (const fact of list) facts.set(fact.id, fact);
				})
				.finally(() => {
					for (const id of part) inFlight.delete(id);
				});
			for (const id of part) inFlight.set(id, pending);
		}
	}
	await Promise.all(ids.map((id) => inFlight.get(id)).filter(Boolean));
	return ids.map((id) => facts.get(id)).filter((f): f is Fact => Boolean(f));
}

// --- media

class Failure extends Error {
	constructor(
		words: string,
		readonly status: number,
	) {
		super(words);
	}
}

/** Sends a change and returns the answer, or throws what the library said was wrong, in words fit to show. */
async function change<T>(method: string, path: string, body?: unknown): Promise<T> {
	const response = await fetch(path, {
		method,
		credentials: "same-origin",
		...(body === undefined ? {} : body instanceof File ? { body } : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
	});
	if (response.ok) return response.json() as Promise<T>;
	const said = await response.text();
	let words = said;
	try {
		words = JSON.parse(said).error;
	} catch {
		// A refused file is answered in plain text.
	}
	throw new Failure(words.replace(/^REFUSED: /, "").trim() || `It did not work (${response.status}).`, response.status);
}

export const loadMedia = (query: string, signal?: AbortSignal): Promise<MediaPage> => get<MediaPage>(`/api/media?${query}`, signal);
export const loadItem = (id: string, signal: AbortSignal): Promise<MediaDetail> => get<MediaDetail>(`/api/media/${id}`, signal);
export const saveItem = (id: string, about: { title: string; description: string; collection: string; tags: string[] }): Promise<MediaDetail> =>
	change("POST", `/api/media/${id}`, about);
export const deleteItem = (id: string): Promise<{ said: string }> => change("DELETE", `/api/media/${id}`);
export const loadAttached = (book: string): Promise<Attached> => get<Attached>(`/api/attached/${book}`);
export const setAttached = (on: boolean, media: string, book: string, chapter: string): Promise<{ said: string }> =>
	change("POST", on ? "/api/attach" : "/api/detach", { media, book, chapter });
/** Sends a file, and sends it again while the library is busy: it is never doubled. */
export async function sendFile(file: File, about: Record<string, string>, tries = 5): Promise<{ id: string; held: boolean }> {
	try {
		return await change("PUT", `/media?${new URLSearchParams({ name: file.name, ...about })}`, file);
	} catch (error) {
		if (tries <= 1 || (error instanceof Failure && error.status < 500)) throw error;
		await new Promise((resolve) => setTimeout(resolve, (6 - tries) * 2000));
		return sendFile(file, about, tries - 1);
	}
}
