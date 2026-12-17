// The middle column's frame: the bar a small screen needs, a title, the search field, and what scrolls beneath them.
import { type ReactNode, useRef } from "react";
import { ChevronLeft, Clear, Search, Sidebar } from "./icons";
import { useNav } from "./nav";

export function ListPane(props: {
	label: string;
	title?: string;
	meta?: string;
	query: string;
	onQuery: (q: string) => void;
	onDrawer: () => void;
	/** What the search field looks through, when that is not the whole library. */
	within?: string;
	tools?: ReactNode;
	children: ReactNode;
}) {
	const nav = useNav();
	const field = useRef<HTMLInputElement>(null);
	return (
		<section className="pane list" aria-label={props.label}>
			<div className="bar">
				<button type="button" className="icon-button only-medium" aria-label="Show shelves" onClick={props.onDrawer}>
					<Sidebar />
				</button>
				<button type="button" className="back only-narrow" onClick={nav.back}>
					<ChevronLeft />
					<span>Shelves</span>
				</button>
			</div>
			<header className="list-head">
				{props.title === undefined ? null : (
					<>
						<h2 className="list-title">{props.title}</h2>
						{props.meta ? <p className="list-meta">{props.meta}</p> : null}
					</>
				)}
				<label className="search">
					<Search />
					<input
						ref={field}
						type="search"
						placeholder={props.within ? `Search ${props.within}` : "Search"}
						aria-label={`Search ${props.within ?? "the library"}`}
						value={props.query}
						enterKeyHint="search"
						autoComplete="off"
						spellCheck={false}
						onChange={(event) => props.onQuery(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Escape") {
								props.onQuery("");
								field.current?.blur();
							}
						}}
					/>
					{props.query ? (
						<button type="button" className="search-clear" aria-label="Clear search" onClick={() => props.onQuery("")}>
							<Clear />
						</button>
					) : null}
				</label>
				{props.tools}
			</header>
			<div className="list-scroll">{props.children}</div>
		</section>
	);
}
