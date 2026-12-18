// The reading room: shelves on the left, the chosen list in the middle, the chapter on the right. On a
// phone the three are screens that slide over one another. The Worker renders this same component, so the
// first paint is complete HTML and the script only wakes it up.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { loadBook, loadChapter, loadFacts, loadLatest, loadMarks, saveMark, searchLibrary, setAttached } from "./api";
import { Intake, Lightbox, Picker, type Plate } from "./attached";
import { whenIdle } from "./idle";
import { isUnread, List } from "./list";
import { MediaList, MediaView } from "./media";
import { NavContext, type Navigator } from "./nav";
import { Notes } from "./notes";
import { Reader } from "./reader";
import { parseRoute, routeHref, slug } from "./route";
import { Shelves } from "./shelves";
import { useEdgeSwipe } from "./swipe";
import type { Book, BookSummary, Boot, LatestItem, ListRef, Marks, MediaItem, Route, SearchHit, Shelf } from "./types";
import type { Picked } from "./uploads";
import { typingPause, useMedia } from "./use-media";

function findSummary(shelves: Shelf[], id: string | undefined): BookSummary | undefined {
	if (!id) return undefined;
	for (const shelf of shelves) for (const book of shelf.books) if (book.id === id) return book;
	return undefined;
}

/** The words a list was asked for, for the search field. */
const wordsOf = (list: ListRef): string => ("q" in list ? list.q : "");

/** How deep a phone is in the stack: 0 shelves, 1 a list, 2 a chapter or a media item. */
const depthOf = (route: Route): number => (route.top ? 0 : route.chapter || route.media || (route.book && route.list.kind !== "book") ? 2 : 1);

export function App({ boot }: { boot: Boot }) {
	const [route, setRoute] = useState<Route>(boot.route);
	const [shelves, setShelves] = useState<Shelf[]>(boot.shelves);
	const [latest, setLatest] = useState<LatestItem[] | null>(boot.latest ?? null);
	const [book, setBook] = useState<Book | null>(boot.book ?? null);
	const [marks, setMarks] = useState<Record<string, Marks>>(() => (boot.book && boot.marks ? { ...boot.marks.parts, [boot.book.id]: boot.marks } : {}));
	/** What a search found, with the words it was found by. */
	const [found, setFound] = useState<{ q: string; hits: SearchHit[] } | null>(boot.hits ? { q: wordsOf(boot.route.list), hits: boot.hits } : null);
	const [query, setQuery] = useState(wordsOf(boot.route.list));
	const [drawer, setDrawer] = useState(false);
	const [note, setNote] = useState<{ ids: string[]; anchor: HTMLElement } | null>(null);
	const [instant, setInstant] = useState(false);
	const [picking, setPicking] = useState(false);
	const [plates, setPlates] = useState<{ plates: Plate[]; start: number } | null>(null);
	const beforeSearch = useRef<ListRef>(boot.route.list.kind === "search" ? { kind: "latest" } : boot.route.list);
	// Callbacks handed to children stay stable and read the current route, shelves and book through these.
	const routeRef = useRef(route);
	const shelvesRef = useRef(shelves);
	const bookRef = useRef(book);
	useLayoutEffect(() => {
		routeRef.current = route;
		shelvesRef.current = shelves;
		bookRef.current = book;
	}, [route, shelves, book]);
	const appRef = useRef<HTMLDivElement>(null);

	const summary = findSummary(shelves, route.book);
	const listSummary = route.list.kind === "book" ? findSummary(shelves, route.list.id) : undefined;
	const current = book && book.id === route.book ? book : null;
	const chapter = current
		? (current.chapters.find((c) => c.key === route.chapter) ??
			(route.chapter ? current.chapters.find((c) => slug(c.title) === route.chapter) : undefined) ??
			(route.chapter ? undefined : current.chapters[0]))
		: undefined;

	const media = useMedia(boot, route);

	// --- navigation

	const go = useCallback((next: Route, options: { replace?: boolean } = {}) => {
		const href = routeHref(next);
		const depth = depthOf(next);
		if (options.replace) history.replaceState({ depth, inApp: history.state?.inApp ?? false }, "", href);
		else history.pushState({ depth, inApp: true }, "", href);
		setInstant(false);
		setDrawer(false);
		setNote(null);
		setPicking(false);
		setPlates(null);
		if (next.list.kind !== "search") {
			beforeSearch.current = next.list;
			setQuery(wordsOf(next.list));
		}
		setRoute(next);
	}, []);

	const back = useCallback(() => {
		const now = routeRef.current;
		if (history.state?.inApp) {
			history.back();
			return;
		}
		const depth = depthOf(now);
		go(depth === 2 ? { list: now.list, book: now.list.kind === "book" ? now.list.id : undefined } : { list: now.list, top: true }, { replace: true });
	}, [go]);

	const prefetch = useCallback((to: Route) => {
		const target = findSummary(shelvesRef.current, to.book);
		if (!target) return;
		const open = bookRef.current?.id === target.id ? Promise.resolve(bookRef.current) : loadBook(target.id, target.version ?? target.edition, to.chapter);
		void open.then(
			(book) => {
				const chapter = book.chapters.find((c) => c.key === to.chapter);
				if (chapter && chapter.html === undefined) return loadChapter(book, chapter).then(() => undefined);
			},
			() => undefined,
		);
	}, []);

	const navigator = useMemo<Navigator>(() => ({ go, back, prefetch }), [go, back, prefetch]);
	useEdgeSwipe(appRef, back);

	useEffect(() => {
		if (!history.state) history.replaceState({ depth: depthOf(routeRef.current), inApp: false }, "", location.href);
		const onPop = (event: PopStateEvent): void => {
			const next = parseRoute(location.pathname, location.search);
			if (!next) {
				location.reload();
				return;
			}
			// When the browser has already animated a swipe back, the panes move without a second animation.
			setInstant(Boolean((event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition));
			setNote(null);
			setDrawer(false);
			setPicking(false);
			setPlates(null);
			setQuery(wordsOf(next.list));
			setRoute(next);
		};
		addEventListener("popstate", onPop);
		return () => removeEventListener("popstate", onPop);
	}, []);

	// --- data for the route

	// The version last asked for. The shelves may name an older one than the library has, and asking again would not change that.
	const asked = useRef("");
	useEffect(() => {
		if (!route.book) return;
		const target = findSummary(shelvesRef.current, route.book);
		const wanted = target ? (target.version ?? target.edition) : 0;
		const version = `${route.book}/${wanted}`;
		if (book?.id === route.book && (!target || (book.version ?? book.edition) === wanted || asked.current === version)) return;
		let live = true;
		loadBook(route.book, wanted, route.chapter).then(
			(b) => {
				if (!live) return;
				asked.current = version;
				// A book folded into another opens as that book.
				if (b.id !== route.book) return go({ list: { kind: "book", id: b.id }, book: b.id }, { replace: true });
				// A chapter already on the page keeps its words while it is the same.
				setBook((prev) =>
					prev && prev.id === b.id
						? {
								...b,
								chapters: b.chapters.map((c) =>
									c.html !== undefined ? c : { ...c, html: prev.chapters.find((p) => p.key === c.key && p.edition === c.edition)?.html },
								),
							}
						: b,
				);
			},
			() => undefined,
		);
		return () => {
			live = false;
		};
	}, [route.book, route.chapter, book, go]);

	// A chapter's words arrive when it is opened, and those of the next while it is read.
	const missing = current && chapter && chapter.html === undefined ? `${current.id}|${chapter.key}` : "";
	useEffect(() => {
		if (!missing || !current || !chapter) return;
		let live = true;
		loadChapter(current, chapter).then(
			(html) => {
				if (!live) return;
				setBook((b) => (b && b.id === current.id ? { ...b, chapters: b.chapters.map((c) => (c.key === chapter.key ? { ...c, html } : c)) } : b));
			},
			() => undefined,
		);
		return () => {
			live = false;
		};
	}, [missing, current, chapter]);
	const following = current && chapter?.html !== undefined ? current.chapters[current.chapters.indexOf(chapter) + 1] : undefined;
	useEffect(() => {
		if (!current || !following || following.html !== undefined) return;
		return whenIdle(() => void loadChapter(current, following).catch(() => undefined));
	}, [current, following]);

	const unmarked = route.book && !marks[route.book] ? route.book : "";
	useEffect(() => {
		if (!unmarked) return;
		let live = true;
		loadMarks(unmarked).then(
			(m) => live && setMarks((all) => ({ ...all, ...m.parts, [unmarked]: m })),
			() => undefined,
		);
		return () => {
			live = false;
		};
	}, [unmarked]);

	useEffect(() => {
		if (route.list.kind !== "latest" || latest) return;
		loadLatest().then(setLatest, () => undefined);
	}, [route.list.kind, latest]);

	const q = route.list.kind === "search" ? route.list.q : "";
	const answered = found?.q === q;
	useEffect(() => {
		if (!q || answered) return;
		const control = new AbortController();
		const t = setTimeout(
			() =>
				searchLibrary(q, control.signal).then(
					(hits) => setFound({ q, hits }),
					() => undefined,
				),
			typingPause(q),
		);
		return () => {
			clearTimeout(t);
			control.abort();
		};
	}, [q, answered]);

	// The open chapter's facts arrive while the reader reads, so a note opens at once.
	useEffect(() => {
		if (!chapter?.html) return;
		const ids = [...new Set([...chapter.html.matchAll(/data-f="([^"]+)"/g)].flatMap((m) => m[1]!.split(" ")))];
		if (!ids.length) return;
		return whenIdle(() => void loadFacts(ids).catch(() => undefined));
	}, [chapter?.html]);

	// --- reading marks

	const applyMark = useCallback((bookId: string, title: string, edition: number, read: boolean, revisedAt: number) => {
		setMarks((all) => {
			const m = all[bookId];
			if (!m) return all;
			const chapters = { ...m.chapters };
			if (read) chapters[title] = Math.max(chapters[title] ?? 0, edition);
			else delete chapters[title];
			return { ...all, [bookId]: { baseline: read ? m.baseline : Math.min(m.baseline, revisedAt - 1), chapters } };
		});
		setLatest((items) => items?.map((item) => (item.book === bookId && item.chapter === title ? { ...item, fresh: !read } : item)) ?? null);
		if (read)
			setShelves((all) =>
				all.map((s) => ({ ...s, books: s.books.map((b) => (b.id === bookId && b.edition <= edition && b.fresh ? { ...b, fresh: false } : b)) })),
			);
		void saveMark(bookId, title, read ? edition : revisedAt, read).catch(() => undefined);
	}, []);

	const opened = chapter && current && route.chapter ? `${current.id}|${chapter.key}` : "";
	useEffect(() => {
		if (!opened || !current || !chapter) return;
		// A part's chapter is marked in the part, at the part's edition.
		const owner = chapter.book ?? current.id;
		const edition = chapter.book ? (current.parts?.find((p) => p.id === chapter.book)?.edition ?? chapter.edition) : current.edition;
		if (!isUnread(marks[owner], chapter.title, chapter.edition)) return;
		const t = setTimeout(() => applyMark(owner, chapter.title, edition, true, chapter.edition), 600);
		return () => clearTimeout(t);
	}, [opened, current, chapter, marks, applyMark]);

	const toggleRead = useCallback(
		(bookId: string, title: string, edition: number, read: boolean) => {
			const b = book?.id === bookId ? book : null;
			applyMark(bookId, title, read ? (b?.edition ?? edition) : edition, read, edition);
		},
		[book, applyMark],
	);

	// --- search

	const onQuery = useCallback(
		(value: string) => {
			setQuery(value);
			const trimmed = value.trim();
			const now = routeRef.current;
			if (now.list.kind === "media") {
				const next: Route = { ...now, list: { ...now.list, q: trimmed } };
				history.replaceState(history.state, "", routeHref(next));
				setRoute(next);
				return;
			}
			if (!trimmed) {
				if (now.list.kind === "search")
					go({ list: beforeSearch.current, book: beforeSearch.current.kind === "book" ? beforeSearch.current.id : undefined }, { replace: true });
				return;
			}
			const href = routeHref({ list: { kind: "search", q: trimmed } });
			const next: Route = { list: { kind: "search", q: trimmed } };
			if (now.list.kind === "search") history.replaceState(history.state, "", href);
			else history.pushState({ depth: 1, inApp: true }, "", href);
			setRoute(next);
		},
		[go],
	);

	// --- media on this page

	const { changed, uploads } = media;
	const holder = chapter && current ? (chapter.book ?? current.id) : "";
	const here = chapter && media.attached ? (media.attached[`${holder}/${chapter.title}`] ?? []) : [];
	const edits = boot.scope !== "reader";
	const collection = route.list.kind === "media" ? route.list.in : "";
	// Files go where the reader is: onto the chapter that is open, or into the collection being looked at.
	const page = route.list.kind !== "media" && chapter ? chapter.title : "";
	const addFiles = uploads.add;
	const onFiles = useCallback(
		(files: Picked[]) => addFiles(files, page ? { book: holder, chapter: page } : { collection }),
		[addFiles, page, holder, collection],
	);
	/** The open item large, with the other pictures of its list on either side. */
	const listed = media.found?.items;
	const onLarge = useCallback(
		(item: MediaItem): void => {
			const pictures = listed?.some((other) => other.id === item.id) ? listed.filter((other) => other.picture) : [item];
			setPlates({ plates: pictures.map(({ id, title }) => ({ id, caption: title })), start: pictures.findIndex((other) => other.id === item.id) });
		},
		[listed],
	);
	const onDetach = useCallback((id: string) => void setAttached(false, id, holder, page).then(changed, changed), [holder, page, changed]);

	// --- keyboard: arrows move through the list, slash searches

	useEffect(() => {
		const onKey = (e: KeyboardEvent): void => {
			const el = e.target as HTMLElement;
			if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, dialog, [contenteditable], .popover, .sheet"))
				return;
			if (e.key === "/") {
				e.preventDefault();
				document.querySelector<HTMLInputElement>(".search input")?.focus();
				return;
			}
			const down = e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "j";
			const up = e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "k";
			if (!down && !up) return;
			if (el.closest(".reader-scroll") && (e.key === "ArrowDown" || e.key === "ArrowUp")) return;
			const rows = [...document.querySelectorAll<HTMLAnchorElement>(".list .rows a.row, .list-scroll > .tiles a.tile")];
			if (!rows.length) return;
			e.preventDefault();
			const at = rows.findIndex((r) => r.getAttribute("aria-current") === "page");
			const nextRow = rows[Math.max(0, Math.min(rows.length - 1, at === -1 ? 0 : at + (down ? 1 : -1)))]!;
			nextRow.scrollIntoView({ block: "nearest" });
			nextRow.click();
		};
		addEventListener("keydown", onKey);
		return () => removeEventListener("keydown", onKey);
	}, []);

	useEffect(() => {
		document.title = media.item
			? `${media.item.title} · Hartlib`
			: route.list.kind === "media"
				? "Media · Hartlib"
				: chapter && route.chapter
					? `${chapter.title} · Hartlib`
					: listSummary
						? `${listSummary.short} · Hartlib`
						: "Hartlib";
	}, [chapter, route.chapter, route.list.kind, listSummary, media.item]);

	const depth = depthOf(route);
	const backLabel = route.list.kind === "book" ? (listSummary?.short ?? "Back") : route.list.kind === "search" ? "Search" : "Latest";

	return (
		<NavContext.Provider value={navigator}>
			<div
				className="app"
				ref={appRef}
				data-depth={depth}
				data-drawer={drawer || undefined}
				data-instant={instant || undefined}
				data-gallery={(route.list.kind === "media" && !route.media) || undefined}
			>
				<a className="skip" href="#reader">
					Skip to the chapter
				</a>
				<Shelves shelves={shelves} route={route} reader={boot.reader} />
				{route.list.kind === "media" ? (
					<>
						<MediaList
							list={route.list}
							open={route.media}
							page={media.found}
							query={query}
							scope={boot.scope}
							onQuery={onQuery}
							onDrawer={() => setDrawer(true)}
							onMore={media.more}
							onFiles={onFiles}
						/>
						<MediaView
							route={route}
							item={media.item}
							shelves={shelves}
							collections={media.found?.collections.map((c) => c.name) ?? []}
							scope={boot.scope}
							onChanged={changed}
							onSaved={media.saved}
							onLarge={onLarge}
						/>
					</>
				) : (
					<>
						<List
							route={route}
							today={boot.today}
							summary={listSummary}
							book={current}
							marks={current ? marks : undefined}
							latest={latest}
							hits={q && found ? found.hits : null}
							media={media.found?.items}
							query={query}
							onQuery={onQuery}
							onToggleRead={toggleRead}
							onDrawer={() => setDrawer(true)}
							selected={chapter?.key}
						/>
						<Reader
							route={route}
							book={current}
							summary={summary}
							chapter={chapter}
							backLabel={backLabel}
							attached={here}
							onNote={(ids, anchor) => setNote({ ids, anchor })}
							onPlates={(plates, start) => setPlates({ plates, start })}
							onAttach={edits ? () => setPicking(true) : undefined}
							onDetach={edits ? onDetach : undefined}
						/>
					</>
				)}
				<div className="drawer-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />
				{note ? <Notes key={note.ids.join(" ")} ids={note.ids} anchor={note.anchor} onClose={() => setNote(null)} /> : null}
				{picking && page ? <Picker book={holder} chapter={page} items={here} onChanged={changed} onFiles={onFiles} onClose={() => setPicking(false)} /> : null}
				{plates ? <Lightbox {...plates} onClose={() => setPlates(null)} /> : null}
				{edits ? (
					<Intake
						where={page ? `Attach to ${page}` : collection ? `Add to ${collection}` : "Add to the library"}
						onFiles={onFiles}
						progress={uploads.progress}
						onClear={uploads.clear}
					/>
				) : null}
			</div>
		</NavContext.Provider>
	);
}
