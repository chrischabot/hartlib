// The media the app has in hand: the list being looked at, the item that is open, and what is attached to the open book.
import { useCallback, useEffect, useRef, useState } from "react";
import { loadAttached, loadItem, loadMedia } from "./api";
import { mediaQuery } from "./route";
import type { Attached, Boot, MediaDetail, MediaPage, Route } from "./types";
import { useUploads } from "./uploads";

/** The question a list asks of the library, which also names the answer. */
function queryOf({ list }: Route): string {
	if (list.kind === "media") return mediaQuery(list) || "q=";
	return list.kind === "search" && list.q ? new URLSearchParams({ q: list.q, limit: "12", strip: "" }).toString() : "";
}

/**
 * How long typing must rest before the library is asked. One or two characters are usually the start of a word, and the
 * library has to read through everything for them; they wait longer, but are not refused, since they can be a Chinese word.
 */
export const typingPause = (q: string): number => ([...q.trim()].length < 3 ? 700 : 250);
/** A chosen kind, tag or order is no typing, and is answered at once. */
const CHOSEN = 0;
/** Items passed over quicker than this are being leafed through. */
const LEAFING_MS = 300;

export function useMedia(boot: Boot, route: Route) {
	const book = route.book;
	// Grows with every change made here, and what was fetched before it is fetched again.
	const [version, setVersion] = useState(0);
	const changed = useCallback(() => setVersion((v) => v + 1), []);
	const uploads = useUploads(changed);

	const query = queryOf(route);
	const [found, setFound] = useState<{ query: string; version: number; page: MediaPage } | null>(
		boot.media ? { query: queryOf(boot.route), version: 0, page: boot.media } : null,
	);
	const current = found?.query === query && found.version === version;
	const words = "q" in route.list ? route.list.q : "";
	const typed = useRef(words);
	useEffect(() => {
		if (!query || current) return;
		const pause = words && words !== typed.current ? typingPause(words) : CHOSEN;
		const control = new AbortController();
		const t = setTimeout(
			() =>
				loadMedia(query, control.signal).then(
					(page) => {
						typed.current = words;
						setFound({ query, version, page });
					},
					() => undefined,
				),
			pause,
		);
		return () => {
			clearTimeout(t);
			control.abort();
		};
	}, [query, words, version, current]);
	const more = useCallback((): void => {
		if (!found) return;
		loadMedia(`${found.query}&from=${found.page.items.length}`).then(
			(next) => setFound((f) => (f === found ? { ...f, page: { ...next, items: [...f.page.items, ...next.items] } } : f)),
			() => undefined,
		);
	}, [found]);

	const [item, setItem] = useState<{ version: number; detail: MediaDetail } | null>(boot.item ? { version: 0, detail: boot.item } : null);
	const id = route.media;
	const itemCurrent = item?.detail.id === id && item?.version === version;
	const lastOpened = useRef(0);
	useEffect(() => {
		if (!id || itemCurrent) return;
		const control = new AbortController();
		const leafing = Date.now() - lastOpened.current < LEAFING_MS;
		lastOpened.current = Date.now();
		const t = setTimeout(
			() =>
				loadItem(id, control.signal).then(
					(detail) => setItem({ version, detail }),
					() => undefined,
				),
			leafing ? 150 : 0,
		);
		return () => {
			clearTimeout(t);
			control.abort();
		};
	}, [id, version, itemCurrent]);
	/** An item just saved comes back as it now is, so only the lists around it are fetched again. */
	const saved = useCallback(
		(detail: MediaDetail): void => {
			setVersion(version + 1);
			setItem({ version: version + 1, detail });
		},
		[version],
	);

	const [attached, setAttached] = useState<{ book: string; version: number; on: Attached } | null>(
		boot.book && boot.attached ? { book: boot.book.id, version: 0, on: boot.attached } : null,
	);
	const attachedCurrent = attached?.book === book && attached?.version === version;
	useEffect(() => {
		if (!book || attachedCurrent) return;
		let live = true;
		loadAttached(book).then(
			(on) => live && setAttached({ book, version, on }),
			() => undefined,
		);
		return () => {
			live = false;
		};
	}, [book, version, attachedCurrent]);

	return {
		/** The last answer stays in view while the next is fetched, unless it answers another kind of list. */
		found: found && query && found.query.includes("limit=") === query.includes("limit=") ? found.page : null,
		more,
		item: item && item.detail.id === id ? item.detail : null,
		attached: attached && attached.book === book ? attached.on : null,
		changed,
		saved,
		uploads,
	};
}
