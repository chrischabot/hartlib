// The right column: one chapter, set for reading, with its toolbar. Note markers in the text open the facts
// they cite.
import { type MouseEvent, memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Gallery, type Plate } from "./attached";
import { longDate } from "./format";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clip, Link } from "./icons";
import { itemRoute } from "./media";
import { Nav, useNav } from "./nav";
import { routeHref } from "./route";
import type { Book, BookSummary, Chapter, MediaItem, Route } from "./types";

interface Props {
	route: Route;
	book: Book | null;
	summary?: BookSummary;
	chapter?: Chapter;
	backLabel: string;
	/** What stands under the chapter. */
	attached: MediaItem[];
	onNote: (ids: string[], anchor: HTMLElement) => void;
	onPlates: (plates: Plate[], start: number) => void;
	/** Absent for a reader who may only look. */
	onAttach?: () => void;
	onDetach?: (id: string) => void;
}

export const Reader = memo(function Reader({ route, book, summary, chapter, backLabel, attached, onNote, onPlates, onAttach, onDetach }: Props) {
	const nav = useNav();
	const scroller = useRef<HTMLDivElement>(null);
	const [scrolled, setScrolled] = useState(false);
	const [copied, setCopied] = useState(false);

	const index = book && chapter ? book.chapters.findIndex((c) => c.key === chapter.key) : -1;
	const at = (i: number): Route | null =>
		book && i >= 0 && i < book.chapters.length ? { list: route.list, book: book.id, chapter: book.chapters[i]!.key } : null;
	const prev = at(index - 1);
	const next = at(index + 1);

	// A new chapter starts at its top, before the browser paints it.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the chapter is what triggers this, not something it reads.
	useLayoutEffect(() => {
		scroller.current?.scrollTo(0, 0);
		setScrolled(false);
	}, [chapter?.key, book?.id]);

	useEffect(() => {
		if (!copied) return;
		const t = setTimeout(() => setCopied(false), 1400);
		return () => clearTimeout(t);
	}, [copied]);

	const copy = (): void => {
		if (!book || !chapter) return;
		const url = new URL(routeHref({ list: { kind: "book", id: book.id }, book: book.id, chapter: chapter.key }), location.origin).toString();
		navigator.clipboard?.writeText(url).then(
			() => setCopied(true),
			() => undefined,
		);
	};

	/** One handler for what is pressed in the page: a note, a book's id, a picture or a file. */
	const follow = (event: MouseEvent<HTMLElement>): void => {
		const target = event.target as HTMLElement;
		const noted = target.closest<HTMLElement>("button[data-f]");
		if (noted) onNote(noted.dataset.f!.split(" "), noted);
		const link = target.closest<HTMLAnchorElement>("a.ref, a[data-m]");
		if (!link || event.button !== 0 || event.metaKey || event.ctrlKey) return;
		event.preventDefault();
		const media = link.dataset.m;
		if (!media) {
			const id = link.getAttribute("href")!.slice(3);
			nav.go({ list: { kind: "book", id }, book: id });
		} else if (link.querySelector("img")) {
			const shown = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-m]")].filter((a) => a.querySelector("img"));
			onPlates(
				shown.map((a) => ({ id: a.dataset.m!, caption: a.dataset.c ?? a.querySelector("img")!.alt })),
				shown.indexOf(link),
			);
		} else nav.go(itemRoute(media));
	};

	const titleOfBook = summary?.short ?? book?.title ?? "";

	return (
		<main className="pane reader" id="reader">
			<div className="reader-bar" data-scrolled={scrolled || undefined}>
				<button type="button" className="back only-narrow" onClick={nav.back}>
					<ChevronLeft />
					<span>{backLabel}</span>
				</button>
				<span className="bar-title" aria-hidden={!scrolled}>
					{scrolled ? chapter?.title : ""}
				</span>
				{chapter ? (
					<div className="tools">
						{onAttach ? (
							<button type="button" className="icon-button" aria-label="Attach pictures or files" title="Attach pictures or files" onClick={onAttach}>
								<Clip />
							</button>
						) : null}
						<button
							type="button"
							className="icon-button"
							aria-label="Previous chapter"
							title="Previous chapter"
							disabled={!prev}
							onClick={() => prev && nav.go(prev, { replace: true })}
						>
							<ChevronUp />
						</button>
						<button
							type="button"
							className="icon-button"
							aria-label="Next chapter"
							title="Next chapter"
							disabled={!next}
							onClick={() => next && nav.go(next, { replace: true })}
						>
							<ChevronDown />
						</button>
						<button type="button" className="icon-button" aria-label={copied ? "Link copied" : "Copy link"} title="Copy link" onClick={copy}>
							<span className="swap" key={copied ? "done" : "link"}>
								{copied ? <Check /> : <Link />}
							</span>
						</button>
					</div>
				) : null}
			</div>
			<div className="reader-scroll" ref={scroller} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 24)}>
				{book && chapter ? (
					// biome-ignore lint/a11y/useKeyWithClickEvents: clicks are delegated from the real buttons and links inside, which turn keys into clicks themselves.
					<article className="chapter" key={`${book.id}/${chapter.key}`} onClick={follow}>
						<p className="chapter-book">
							{route.list.kind === "book" ? <span>{titleOfBook}</span> : <Nav to={{ list: { kind: "book", id: book.id }, book: book.id }}>{titleOfBook}</Nav>}
							{chapter.part ? (
								<span>
									<span aria-hidden="true"> · </span>
									{chapter.part}
								</span>
							) : null}
							<span aria-hidden="true"> · </span>
							<time dateTime={chapter.date}>{longDate(chapter.date)}</time>
						</p>
						<h1>{chapter.title}</h1>
						{chapter.revise ? <p className="notice amber">Needs revision: {chapter.revise}</p> : null}
						{chapter.html === undefined ? (
							<div className="prose-loading" aria-hidden="true" />
						) : (
							<div
								className="prose"
								// biome-ignore lint/security/noDangerouslySetInnerHtml: rendered and escaped on the server by src/reader/markdown.ts.
								dangerouslySetInnerHTML={{ __html: chapter.html }}
							/>
						)}
						<Gallery items={attached} onDetach={onDetach} />
						{next && book.chapters[index + 1] ? (
							<Nav to={next} className="next" replace>
								<span>{book.chapters[index + 1]!.title}</span>
								<ChevronRight />
							</Nav>
						) : null}
					</article>
				) : (
					<p className="empty">{route.book ? "" : "No chapter selected"}</p>
				)}
			</div>
		</main>
	);
});
