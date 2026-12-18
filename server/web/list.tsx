// The middle column: what is in the chosen list (a book's chapters, the latest revisions, or search hits),
// with the search field above it.
import { type MouseEvent, memo, type ReactNode, useCallback, useEffect, useState } from "react";
import { dateGroup, shortDate } from "./format";
import { Disclosure, Dot, Unread } from "./icons";
import { Nav } from "./nav";
import { ListPane } from "./pane";
import { slug } from "./route";
import { Tile } from "./tile";
import type { Book, BookSummary, LatestItem, ListRef, Marks, MediaItem, Route, SearchHit } from "./types";

export const isUnread = (marks: Marks | undefined, title: string, edition: number): boolean =>
	Boolean(marks) && edition > Math.max(marks!.baseline, marks!.chapters[title] ?? 0);

interface Props {
	route: Route;
	today: string;
	summary?: BookSummary;
	book: Book | null;
	/** Marks by stored book: the book's own, and each of its parts'. */
	marks?: Record<string, Marks>;
	latest: LatestItem[] | null;
	hits: SearchHit[] | null;
	/** Pictures and files a search found, beside the chapters it found. */
	media?: MediaItem[];
	query: string;
	onQuery: (q: string) => void;
	onToggleRead: (book: string, title: string, edition: number, read: boolean) => void;
	onDrawer: () => void;
	selected?: string;
}

/** Consecutive runs of items that share a label, in the order they come. */
function runs<T>(items: T[], label: (item: T) => string): Array<{ label: string; items: T[] }> {
	const out: Array<{ label: string; items: T[] }> = [];
	for (const item of items) {
		const l = label(item);
		if (out.at(-1)?.label === l) out.at(-1)!.items.push(item);
		else out.push({ label: l, items: [item] });
	}
	return out;
}

/** Items grouped by label, the groups in the order their first item comes. */
function groups<T>(items: T[], label: (item: T) => string): Array<{ label: string; items: T[] }> {
	const map = new Map<string, T[]>();
	for (const item of items) {
		const l = label(item);
		map.set(l, [...(map.get(l) ?? []), item]);
	}
	return [...map].map(([l, list]) => ({ label: l, items: list }));
}

/** Which bands a book's reader has folded, kept by book so a long book opens the way it was left. */
const FOLDS = "hartlib.sections";

function readFolds(): Record<string, string[]> {
	try {
		return JSON.parse(localStorage.getItem(FOLDS) ?? "{}") ?? {};
	} catch {
		return {};
	}
}

/**
 * The folded bands of the list in view. A book's folds are saved per book; the folds of Latest and of a search last
 * only as long as that list is shown, since their bands change with every revision and every query.
 */
function useFolds(scope: string, persist: boolean) {
	const [folded, setFolded] = useState<{ scope: string; labels: Set<string> }>({ scope, labels: new Set() });
	useEffect(() => {
		setFolded({ scope, labels: new Set(persist ? (readFolds()[scope] ?? []) : []) });
	}, [scope, persist]);
	const labels = folded.scope === scope ? folded.labels : new Set<string>();
	const save = useCallback(
		(next: Set<string>) => {
			setFolded({ scope, labels: next });
			if (!persist) return;
			try {
				const all = readFolds();
				if (next.size) all[scope] = [...next];
				else delete all[scope];
				localStorage.setItem(FOLDS, JSON.stringify(all));
			} catch {
				// Folding still works for this visit.
			}
		},
		[scope, persist],
	);
	return { labels, save };
}

/**
 * A run of rows under a section band, as a mail app heads each date range. The band is the section's heading and stays
 * at the top while its own rows scroll beneath it, until the next section's band pushes it away. Pressing the band
 * folds the section away; Option-click folds or unfolds every section at once, as in the Finder.
 */
const Section = ({
	id,
	label,
	detail,
	count,
	folded,
	onFold,
	children,
}: {
	id: string;
	label?: string;
	detail?: string;
	count: number;
	folded: boolean;
	onFold: (event: MouseEvent) => void;
	children: ReactNode;
}) => (
	<div className="section">
		{label ? (
			<h3 className="section-head">
				<button type="button" className="section-fold" aria-expanded={!folded} aria-controls={id} onClick={onFold}>
					<Disclosure />
					<span className="section-title">
						{label}
						{detail ? <span className="section-detail"> · {detail}</span> : null}
					</span>
					<span className="section-count">
						{count}
						<span className="visually-hidden"> {count === 1 ? "item" : "items"}</span>
					</span>
				</button>
			</h3>
		) : null}
		<ul className="rows" id={id} hidden={folded}>
			{folded ? null : children}
		</ul>
	</div>
);

function title(list: ListRef, summary?: BookSummary): string {
	if (list.kind === "latest") return "Latest";
	if (list.kind === "search") return "Search";
	return summary?.title ?? "";
}

export const List = memo(function List(props: Props) {
	const { route, today, summary, book, marks, latest, hits, query } = props;
	const list = route.list;
	const searching = list.kind === "search";
	const shown = list.kind === "book" && book?.id === list.id ? book : null;
	const scope = list.kind === "book" ? list.id : list.kind === "search" ? `search:${list.q}` : "latest";
	const folds = useFolds(scope, list.kind === "book");
	// The labels of every band in view, so Option-click can fold or unfold them all.
	const bands: string[] = [];
	const fold =
		(label: string) =>
		(event: MouseEvent): void => {
			const next = new Set(folds.labels);
			const folding = !next.has(label);
			for (const l of event.altKey ? bands : [label]) {
				if (folding) next.add(l);
				else next.delete(l);
			}
			folds.save(next);
		};
	const section = (key: string, label: string, count: number, children: ReactNode, detail?: string): ReactNode => {
		const n = bands.push(key);
		return (
			<Section
				key={`${n}:${key}`}
				id={`section-${n}`}
				label={label}
				detail={detail}
				count={count}
				folded={Boolean(label) && folds.labels.has(key)}
				onFold={fold(key)}
			>
				{children}
			</Section>
		);
	};

	// A chapter opened by its arrows or a link unfolds the band it sits under, so the list always shows what is read.
	const selectedBand = shown && props.selected && shown.parts?.length ? (shown.chapters.find((c) => c.key === props.selected)?.part ?? "Overview") : null;
	// biome-ignore lint/correctness/useExhaustiveDependencies: only a change of chapter unfolds; folding the open chapter's own band must stay folded.
	useEffect(() => {
		if (selectedBand && folds.labels.has(selectedBand)) {
			const next = new Set(folds.labels);
			next.delete(selectedBand);
			folds.save(next);
		}
	}, [props.selected, selectedBand]);

	let rows: ReactNode = null;
	let empty = "";
	if (searching) {
		if (hits && !hits.length && list.q) empty = "No results";
		// Hits are grouped under their book, or their part and its book, the group with the best hit first, so no
		// title is repeated on every row.
		rows =
			hits &&
			groups(hits, (hit) => (hit.part ? `${hit.part}\u0000${hit.bookTitle}` : hit.bookTitle)).map((group) =>
				section(
					group.label,
					group.label.split("\u0000")[0]!,
					group.items.length,
					group.items.map((hit) => {
						const key = hit.key ?? slug(hit.chapter);
						const to: Route = { list, book: hit.book, chapter: key };
						return (
							<li key={`${hit.book}/${hit.chapter}`}>
								<Nav to={to} className="row" current={route.book === hit.book && props.selected === key} replace>
									<span className="row-top">
										<span className="row-title whole">{hit.chapter}</span>
									</span>
									<span className="row-preview">{highlight(hit.snippet, list.q)}</span>
								</Nav>
							</li>
						);
					}),
					group.label.split("\u0000")[1],
				),
			);
	} else if (list.kind === "latest") {
		rows =
			latest &&
			runs(latest, (item) => dateGroup(item.date, today)).map((group) =>
				section(
					group.label,
					group.label,
					group.items.length,
					group.items.map((item) => {
						const key = item.key ?? (item.chapter ? slug(item.chapter) : undefined);
						const to: Route = { list, book: item.book, chapter: key };
						// Under Today or Yesterday the row's own date would only repeat its heading.
						const day =
							group.label === "Today" || group.label === "Yesterday" ? null : (
								<time className="row-date" dateTime={item.date}>
									{shortDate(item.date, today)}
								</time>
							);
						return (
							<li key={`${item.book}/${item.chapter ?? ""}`}>
								<Nav to={to} className="row" current={route.book === item.book && (key ? props.selected === key : !route.chapter)}>
									<Dot label={item.fresh ? "Unread" : undefined} />
									<span className="row-top">
										<span className="row-title">{item.bookTitle}</span>
										{day}
									</span>
									{item.chapter ? <span className="row-sub">{item.part ? `${item.part} · ${item.chapter}` : item.chapter}</span> : null}
									{item.note ? <span className={item.chapter ? "row-preview one" : "row-preview"}>{item.note}</span> : null}
								</Nav>
							</li>
						);
					}),
				),
			);
	} else if (shown) {
		const partEdition = (id: string): number => shown.parts?.find((p) => p.id === id)?.edition ?? shown.edition;
		// A book in parts heads each part with a band, and its own opening chapters with "Overview", so every chapter sits
		// under a heading; a single volume is one run and needs none.
		const sections = shown.parts?.length ? runs(shown.chapters, (c) => c.part ?? "Overview") : [{ label: "", items: shown.chapters }];
		rows = sections.map((run) =>
			section(
				run.label,
				run.label,
				run.items.length,
				run.items.map((chapter) => {
					const owner = chapter.book ?? shown.id;
					const unread = isUnread(marks?.[owner], chapter.title, chapter.edition);
					return (
						<li key={chapter.key} className="has-action">
							<Nav
								to={{ list, book: shown.id, chapter: chapter.key }}
								className="row"
								current={props.selected === chapter.key}
								replace={Boolean(route.chapter)}
							>
								<Dot label={unread ? "Unread" : undefined} />
								<span className="row-top">
									<span className="row-title whole">{chapter.title}</span>
									<time className="row-date" dateTime={chapter.date}>
										{shortDate(chapter.date, today)}
									</time>
								</span>
								<span className="row-preview">
									{chapter.revise ? (
										<span className="flag" title={chapter.revise}>
											Needs revision ·{" "}
										</span>
									) : null}
									{chapter.preview}
								</span>
							</Nav>
							<button
								type="button"
								className="row-action icon-button"
								aria-label={unread ? "Mark as read" : "Mark as unread"}
								title={unread ? "Mark as read" : "Mark as unread"}
								onClick={() => props.onToggleRead(owner, chapter.title, chapter.book && unread ? partEdition(owner) : chapter.edition, unread)}
							>
								<Unread on={!unread} />
							</button>
						</li>
					);
				}),
			),
		);
	}

	const loading = (list.kind === "book" && !shown) || (list.kind === "latest" && !latest) || (searching && !hits && Boolean(list.q));
	const meta = shown
		? [
				shown.parts?.length ? `${shown.parts.length} parts` : shown.kind === "report" ? "Report" : `Edition ${shown.edition}`,
				`${shown.chapters.length} chapters`,
				shortDate(shown.date, today),
			]
				.filter(Boolean)
				.join(" · ")
		: "";

	const strip = searching && list.q ? (props.media ?? []) : [];
	if (strip.length) empty = "";
	return (
		<ListPane
			label={title(list, summary) || "List"}
			title={searching ? undefined : title(list, summary)}
			meta={meta}
			query={query}
			onQuery={props.onQuery}
			onDrawer={props.onDrawer}
		>
			{loading ? (
				<div className="rows-loading" aria-hidden="true" />
			) : empty ? (
				<p className="empty">{empty}</p>
			) : (
				<div className="sections">
					{strip.length
						? section(
								"Media",
								"Media",
								strip.length,
								<li className="tiles">
									{strip.map((item) => (
										<Tile
											key={item.id}
											item={item}
											to={{ list: { kind: "media", q: list.kind === "search" ? list.q : "", in: "", type: "" }, media: item.id }}
										/>
									))}
								</li>,
							)
						: null}
					{rows}
				</div>
			)}
		</ListPane>
	);
});

function highlight(text: string, q: string): ReactNode {
	const words = q
		.split(/\s+/)
		.map((w) => w.replace(/["()*:^]/g, ""))
		.filter((w) => w.length >= 2);
	if (!words.length) return text;
	const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
	// biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string have no identity but their place.
	return text.split(pattern).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}
