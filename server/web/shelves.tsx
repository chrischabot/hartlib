// The left column: Latest, then each shelf of books, then who is signed in.
import { memo, useEffect, useState } from "react";
import { Disclosure, Dot, Latest, Mark, Pictures, SignOut } from "./icons";
import { Nav } from "./nav";
import type { Route, Shelf } from "./types";

const FOLDS = "hartlib.folded";

function readFolds(): Record<string, boolean> | null {
	try {
		return JSON.parse(localStorage.getItem(FOLDS) ?? "null");
	} catch {
		return null;
	}
}

export const Shelves = memo(function Shelves({ shelves, route, reader }: { shelves: Shelf[]; route: Route; reader: string }) {
	const [folded, setFolded] = useState<Record<string, boolean>>(() => Object.fromEntries(shelves.map((s) => [s.name, Boolean(s.folded)])));
	useEffect(() => {
		const saved = readFolds();
		if (saved) setFolded((now) => ({ ...now, ...saved }));
	}, []);
	const toggle = (name: string): void => {
		const next = { ...folded, [name]: !folded[name] };
		setFolded(next);
		try {
			localStorage.setItem(FOLDS, JSON.stringify(next));
		} catch {
			// Folding still works for this visit.
		}
	};
	const onLatest = route.list.kind === "latest" && !route.top;
	const openBook = route.list.kind === "book" ? route.list.id : null;

	return (
		<nav className="pane shelves" aria-label="Shelves">
			<div className="shelves-head">
				<Mark />
				<span className="wordmark">Hartlib</span>
			</div>
			<div className="shelves-scroll">
				<Nav to={{ list: { kind: "latest" } }} className="shelf-row latest" current={onLatest}>
					<Latest />
					<span className="shelf-title">Latest</span>
				</Nav>
				<Nav to={{ list: { kind: "media", q: "", in: "", type: "" } }} className="shelf-row" current={route.list.kind === "media"}>
					<Pictures />
					<span className="shelf-title">Media</span>
				</Nav>
				{shelves.map((shelf) => {
					const isFolded = folded[shelf.name] ?? false;
					const id = `shelf-${shelf.name.replace(/\W+/g, "-").toLowerCase()}`;
					return (
						<section key={shelf.name} className="shelf">
							<h2>
								<button type="button" className="shelf-name" aria-expanded={!isFolded} aria-controls={id} onClick={() => toggle(shelf.name)}>
									{shelf.name}
									<Disclosure />
								</button>
							</h2>
							<ul id={id} hidden={isFolded}>
								{isFolded
									? null
									: shelf.books.map((book) => (
											<li key={book.id}>
												<Nav to={{ list: { kind: "book", id: book.id }, book: book.id }} className="shelf-row" current={openBook === book.id}>
													<span className="shelf-title" title={book.title}>
														{book.short}
													</span>
													<Dot label={book.fresh ? "New edition" : undefined} />
												</Nav>
											</li>
										))}
							</ul>
						</section>
					);
				})}
			</div>
			<div className="shelves-foot">
				<span className="reader-name">{reader}</span>
				<a className="icon-button" href="/signout" aria-label="Sign out" title="Sign out">
					<SignOut />
				</a>
			</div>
		</nav>
	);
});
