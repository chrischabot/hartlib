// Media: every picture, document and recording as a grid that can be searched and narrowed, and one of them opened.
import { type FormEvent, memo, useEffect, useState } from "react";
import { deleteItem, loadBook, saveItem, setAttached } from "./api";
import { longDate } from "./format";
import { Bin, Check, ChevronLeft, Close, Download, Link } from "./icons";
import { follow, Nav, plain, useNav } from "./nav";
import { ListPane } from "./pane";
import { routeHref } from "./route";
import { Tile } from "./tile";
import type { Book, Boot, MediaDetail, MediaItem, MediaPage, MediaRef, Route, Shelf } from "./types";
import { type Picked, picked } from "./uploads";

const KINDS: Array<[string, string]> = [
	["image", "Pictures"],
	["document", "Documents"],
	["presentation", "Slides"],
	["spreadsheet", "Spreadsheets"],
	["video", "Video"],
	["audio", "Audio"],
	["other", "Other files"],
];

export const FileButton = ({ onFiles, label = "Add files" }: { onFiles: (files: Picked[]) => void; label?: string }) => (
	<label className="pill">
		{label}
		<input
			type="file"
			multiple
			className="visually-hidden"
			onChange={(event) => {
				onFiles(picked(event.target.files ?? []));
				// The same file may be chosen again after it failed.
				event.target.value = "";
			}}
		/>
	</label>
);

export const MediaList = memo(function MediaList(props: {
	list: MediaRef;
	open?: string;
	page: MediaPage | null;
	query: string;
	scope: Boot["scope"];
	onQuery: (q: string) => void;
	onDrawer: () => void;
	onMore: () => void;
	onFiles: (files: Picked[]) => void;
}) {
	const { list, open, page } = props;
	const nav = useNav();
	const narrow = (more: Partial<MediaRef>): void => nav.go({ list: { ...list, ...more }, media: open }, { replace: true });
	const narrowed = Boolean(list.q || list.in || list.type || list.tag);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the grid takes a new shape when an item opens or closes, and that is when it may be lost from view.
	useEffect(() => {
		document.querySelector(".tile[aria-current]")?.scrollIntoView?.({ block: "nearest" });
	}, [open]);

	return (
		<ListPane
			label="Media"
			title={list.in || "Media"}
			meta={page ? `${page.total} ${page.total === 1 ? "item" : "items"}` : ""}
			query={props.query}
			onQuery={props.onQuery}
			onDrawer={props.onDrawer}
			within="media"
			tools={
				<div className="narrow">
					<select aria-label="Collection" value={list.in} onChange={(event) => narrow({ in: event.target.value, tag: "" })}>
						<option value="">All collections</option>
						{page?.collections.map((c) => (
							<option key={c.name} value={c.name}>
								{c.name} ({c.count})
							</option>
						))}
					</select>
					<select aria-label="Kind" value={list.type} onChange={(event) => narrow({ type: event.target.value })}>
						<option value="">All kinds</option>
						{KINDS.map(([kind, name]) => (
							<option key={kind} value={kind}>
								{name}
							</option>
						))}
					</select>
					{page?.tags.length || list.tag ? (
						<select aria-label="Tag" value={list.tag ?? ""} onChange={(event) => narrow({ tag: event.target.value })}>
							<option value="">All tags</option>
							{list.tag && !page?.tags.some((t) => t.name === list.tag) ? <option value={list.tag}>{list.tag}</option> : null}
							{page?.tags.map((t) => (
								<option key={t.name} value={t.name}>
									{t.name} ({t.count})
								</option>
							))}
						</select>
					) : null}
					{list.q ? null : (
						<select aria-label="Order" value={list.by ?? ""} onChange={(event) => narrow({ by: event.target.value })}>
							<option value="">Newest first</option>
							<option value="title">By title</option>
						</select>
					)}
					{props.scope === "reader" ? null : <FileButton onFiles={props.onFiles} />}
				</div>
			}
		>
			{page && !page.items.length ? (
				<p className="empty">{narrowed ? "Nothing matches" : props.scope === "reader" ? "No media yet" : "Drop pictures, documents or whole folders here"}</p>
			) : (
				<div className="tiles">
					{page?.items.map((item) => (
						<Tile key={item.id} item={item} to={{ list, media: item.id }} current={open === item.id} replace={Boolean(open)} />
					))}
				</div>
			)}
			{page && page.items.length < page.total ? (
				<button type="button" className="pill more" onClick={props.onMore}>
					Show more
				</button>
			) : null}
		</ListPane>
	);
});

function Shown({ item, onLarge }: { item: MediaDetail; onLarge: () => void }) {
	const file = `/media/${item.id}/file`;
	if (item.picture)
		return (
			<a
				className="media-shown"
				href={file}
				title="See it large"
				onClick={(event) => {
					if (!plain(event)) return;
					event.preventDefault();
					onLarge();
				}}
			>
				<img src={`/media/${item.id}/large`} alt={item.description || item.title} width={item.width} height={item.height} />
			</a>
		);
	// biome-ignore lint/a11y/useMediaCaption: these are the owner's own recordings, and what is said about them stands beside them.
	if (item.kind === "video") return <video className="media-shown" src={`${file}#t=0.1`} controls preload="metadata" playsInline />;
	// biome-ignore lint/a11y/useMediaCaption: as above.
	if (item.kind === "audio") return <audio className="media-shown" src={file} controls preload="metadata" />;
	if (item.type === "application/pdf") return <iframe className="media-shown" src={file} title={item.title} />;
	return null;
}

function About({ item, collections, onSaved, onDone }: { item: MediaDetail; collections: string[]; onSaved: (item: MediaDetail) => void; onDone: () => void }) {
	const [problem, setProblem] = useState("");
	const save = (event: FormEvent<HTMLFormElement>): void => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const said = (name: string): string => String(form.get(name) ?? "");
		saveItem(item.id, { title: said("title"), description: said("description"), collection: said("collection"), tags: said("tags").split(",") }).then(
			(now) => {
				onSaved(now);
				onDone();
			},
			(error: Error) => setProblem(error.message),
		);
	};
	return (
		<form className="about" onSubmit={save}>
			<label>
				Title
				<input name="title" defaultValue={item.title} required />
			</label>
			<label>
				Description
				<textarea name="description" defaultValue={item.description} rows={5} placeholder="What it shows, in the words you would search for" />
			</label>
			<label>
				Collection
				<input name="collection" defaultValue={item.collection} list="collections" />
			</label>
			<datalist id="collections">
				{collections.map((name) => (
					<option key={name} value={name} />
				))}
			</datalist>
			<label>
				Tags
				<input name="tags" defaultValue={item.tags.join(", ")} placeholder="Separated by commas" />
			</label>
			{problem ? (
				<p className="problem" role="alert">
					{problem}
				</p>
			) : null}
			<div className="about-actions">
				<button type="submit" className="pill dark">
					Save
				</button>
				<button type="button" className="pill" onClick={onDone}>
					Cancel
				</button>
			</div>
		</form>
	);
}

/** Choosing a page: a book, then one of its chapters. */
function AddToPage({ item, shelves, onChanged }: { item: MediaDetail; shelves: Shelf[]; onChanged: () => void }) {
	const [book, setBook] = useState<Book | null>(null);
	const [problem, setProblem] = useState("");
	const choose = (id: string): void => {
		setBook(null);
		setProblem("");
		const summary = shelves.flatMap((shelf) => shelf.books).find((b) => b.id === id);
		if (summary) loadBook(id, summary.version ?? summary.edition).then(setBook, () => setProblem("That book could not be opened."));
	};
	const attach = (key: string): void => {
		const chapter = book?.chapters.find((c) => c.key === key);
		if (chapter) setAttached(true, item.id, chapter.book ?? book!.id, chapter.title).then(onChanged, (error: Error) => setProblem(error.message));
	};
	return (
		<div className="narrow">
			<select aria-label="Book" defaultValue="" onChange={(event) => choose(event.target.value)}>
				<option value="">Add to a page…</option>
				{shelves.map((shelf) => (
					<optgroup key={shelf.name} label={shelf.name}>
						{shelf.books.map((b) => (
							<option key={b.id} value={b.id}>
								{b.title}
							</option>
						))}
					</optgroup>
				))}
			</select>
			{book ? (
				<select aria-label="Chapter" value="" onChange={(event) => attach(event.target.value)}>
					<option value="">Which chapter?</option>
					{book.chapters.map((c) => (
						<option key={c.key} value={c.key}>
							{c.part ? `${c.part}: ${c.title}` : c.title}
						</option>
					))}
				</select>
			) : null}
			{problem ? (
				<p className="problem" role="alert">
					{problem}
				</p>
			) : null}
		</div>
	);
}

export function MediaView(props: {
	route: Route;
	item: MediaDetail | null;
	shelves: Shelf[];
	collections: string[];
	scope: Boot["scope"];
	onChanged: () => void;
	onSaved: (item: MediaDetail) => void;
	onLarge: (item: MediaItem) => void;
}) {
	const { route, item, scope, onChanged } = props;
	const nav = useNav();
	const [editing, setEditing] = useState(false);
	const [copied, setCopied] = useState(false);
	const [problem, setProblem] = useState("");
	const all: Route = { list: route.list };
	const edits = scope !== "reader";
	// biome-ignore lint/correctness/useExhaustiveDependencies: another item starts afresh.
	useEffect(() => {
		setEditing(false);
		setCopied(false);
		setProblem("");
	}, [item?.id]);
	const fail = (error: Error): void => setProblem(error.message);
	const remove = (): void => {
		if (
			!item ||
			!confirm(
				`Delete "${item.title}" for good?${item.places.length ? ` It is shown on ${item.places.length} ${item.places.length === 1 ? "page" : "pages"}.` : ""}`,
			)
		)
			return;
		deleteItem(item.id).then(() => {
			nav.go(all, { replace: true });
			onChanged();
		}, fail);
	};

	return (
		<main className="pane reader" id="reader">
			<div className="reader-bar">
				<button type="button" className="back only-narrow" onClick={nav.back}>
					<ChevronLeft />
					<span>Media</span>
				</button>
				{item ? (
					<div className="tools">
						<button
							type="button"
							className="icon-button"
							aria-label={copied ? "Copied" : "Copy the line that places it in a chapter"}
							title="Copy the line that places it in a chapter"
							onClick={() => navigator.clipboard?.writeText(`![${item.title.replace(/[[\]]/g, "")}](${item.id})`).then(() => setCopied(true), fail)}
						>
							{copied ? <Check /> : <Link />}
						</button>
						<a className="icon-button" href={`/media/${item.id}/file?download`} aria-label="Download" title="Download">
							<Download />
						</a>
						{scope === "owner" ? (
							<button type="button" className="icon-button" aria-label="Delete" title="Delete" onClick={remove}>
								<Bin />
							</button>
						) : null}
						<Nav to={all} className="icon-button wide-only" label="Close" replace>
							<Close />
						</Nav>
					</div>
				) : null}
			</div>
			<div className="reader-scroll">
				{item ? (
					<article className="chapter media" key={item.id}>
						<Shown item={item} onLarge={() => props.onLarge(item)} />
						<h1>{item.title}</h1>
						<p className="chapter-book">
							{[item.name, item.width ? `${item.width} × ${item.height}` : "", item.size, longDate(item.added), item.id].filter(Boolean).join(" · ")}
						</p>
						{problem ? (
							<p className="problem" role="alert">
								{problem}
							</p>
						) : null}
						{editing ? (
							<About item={item} collections={props.collections} onSaved={props.onSaved} onDone={() => setEditing(false)} />
						) : (
							<>
								<p className="media-said">
									{item.description ||
										(item.read ? "No description. Search looks through its text." : "No description yet, so search finds it only by its title and tags.")}
								</p>
								<p className="chips">
									{item.collection ? <Nav to={{ list: { kind: "media", q: "", in: item.collection, type: "" } }}>{item.collection}</Nav> : null}
									{item.tags.map((tag) => (
										<Nav key={tag} to={{ list: { kind: "media", q: "", in: "", type: "", tag } }}>
											{tag}
										</Nav>
									))}
									{edits ? (
										<button type="button" className="pill" onClick={() => setEditing(true)}>
											{item.description ? "Edit" : "Describe it"}
										</button>
									) : null}
								</p>
							</>
						)}
						<section className="places" aria-label="Pages it is on">
							{item.places.map((place) => (
								<p key={`${place.holder}/${place.chapter}/${place.inText}`}>
									<Nav to={{ list: { kind: "book", id: place.book }, book: place.book, chapter: place.key }}>
										{place.bookTitle} · {place.chapter}
									</Nav>
									{edits && !place.inText ? (
										<button
											type="button"
											className="icon-button small"
											aria-label={`Take it off ${place.chapter}`}
											title="Take it off this page"
											onClick={() => setAttached(false, item.id, place.holder, place.chapter).then(onChanged, fail)}
										>
											<Close />
										</button>
									) : null}
								</p>
							))}
							{edits ? <AddToPage key={item.places.length} item={item} shelves={props.shelves} onChanged={onChanged} /> : null}
						</section>
						{item.html ? (
							// biome-ignore lint/a11y/useKeyWithClickEvents: the clicks come from the links inside, which turn keys into clicks themselves.
							// biome-ignore lint/a11y/noStaticElementInteractions: as above.
							<div
								className="prose"
								onClick={(event) => follow(event, nav)}
								// biome-ignore lint/security/noDangerouslySetInnerHtml: rendered and escaped on the server by src/reader/markdown.ts.
								dangerouslySetInnerHTML={{ __html: item.html }}
							/>
						) : null}
					</article>
				) : null}
			</div>
		</main>
	);
}

/** The address of an item on its own, for a page that shows it among other things. */
export const itemRoute = (id: string): Route => ({ list: { kind: "media", q: "", in: "", type: "" }, media: id });
export const itemHref = (id: string): string => routeHref(itemRoute(id));
