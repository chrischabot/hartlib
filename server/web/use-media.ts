// The media the app has in hand: the list being looked at, the item that is open, and what is attached to the open book.
import { useCallback, useEffect, useState } from "react";
import { loadAttached, loadItem, loadMedia } from "./api";
import type { Attached, Boot, MediaDetail, MediaPage, Route } from "./types";
import { useUploads } from "./uploads";

/** The question a list asks of the library, which also names the answer. */
function queryOf({ list }: Route): string {
	if (list.kind === "media") return new URLSearchParams({ q: list.q, in: list.in, type: list.type }).toString();
	return list.kind === "search" && list.q ? new URLSearchParams({ q: list.q, limit: "12" }).toString() : "";
}

export function useMedia(boot: Boot, route: Route, book: string | undefined) {
	// Grows with every change made here, and what was fetched before it is fetched again.
	const [version, setVersion] = useState(0);
	const changed = useCallback(() => setVersion((v) => v + 1), []);
	const uploads = useUploads(changed);

	const query = queryOf(route);
	const [found, setFound] = useState<{ query: string; version: number; page: MediaPage } | null>(
		boot.media ? { query: queryOf(boot.route), version: 0, page: boot.media } : null,
	);
	const current = found?.query === query && found.version === version;
	useEffect(() => {
		if (!query || current) return;
		const control = new AbortController();
		const t = setTimeout(
			() =>
				loadMedia(query, control.signal).then(
					(page) => setFound({ query, version, page }),
					() => undefined,
				),
			120,
		);
		return () => {
			clearTimeout(t);
			control.abort();
		};
	}, [query, version, current]);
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
	useEffect(() => {
		if (!id || itemCurrent) return;
		let live = true;
		loadItem(id).then(
			(detail) => live && setItem({ version, detail }),
			() => undefined,
		);
		return () => {
			live = false;
		};
	}, [id, version, itemCurrent]);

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
		uploads,
	};
}
