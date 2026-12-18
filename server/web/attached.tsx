// Media on a chapter's page: the pictures and files under its words, choosing what stands there, a picture seen large,
// and files dropped anywhere in the window.
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { loadMedia, setAttached } from "./api";
import { ChevronLeft, ChevronRight, Close } from "./icons";
import { FileButton, itemHref } from "./media";
import { useNav } from "./nav";
import { Face } from "./tile";
import type { MediaItem } from "./types";
import { dropped, type Picked, type Progress, picked } from "./uploads";

/** What stands under a chapter. The page's own click handler opens each, as it does a picture among the words. */
export function Gallery({ items, onDetach }: { items: MediaItem[]; onDetach?: (id: string) => void }) {
	if (!items.length) return null;
	return (
		<section className="gallery" aria-label="Attached to this chapter">
			<div className="tiles">
				{items.map((item) => (
					<div key={item.id} className="has-action">
						<a className="tile" href={itemHref(item.id)} data-m={item.id} data-c={item.caption || item.title}>
							<Face item={item} />
						</a>
						{onDetach ? (
							<button
								type="button"
								className="tile-action icon-button small"
								aria-label={`Take ${item.title} off this page`}
								title="Take it off this page"
								onClick={() => onDetach(item.id)}
							>
								<Close />
							</button>
						) : null}
					</div>
				))}
			</div>
		</section>
	);
}

/** A window over the page. The browser keeps the focus inside it and closes it on Escape. */
function Dialog({ className, label, onClose, children }: { className: string; label: string; onClose: () => void; children: ReactNode }) {
	const dialog = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const el = dialog.current!;
		el.showModal();
		return () => el.close();
	}, []);
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it, which the browser sees to.
		<dialog ref={dialog} className={className} aria-label={label} onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
			{children}
		</dialog>
	);
}

/** Choosing what stands under a chapter: press an item to put it there, and again to take it off. */
export function Picker(props: {
	book: string;
	chapter: string;
	items: MediaItem[];
	onChanged: () => void;
	onFiles: (files: Picked[]) => void;
	onClose: () => void;
}) {
	const [query, setQuery] = useState("");
	const [found, setFound] = useState<MediaItem[] | null>(null);
	const [problem, setProblem] = useState("");
	const on = new Set(props.items.map((item) => item.id));
	// biome-ignore lint/correctness/useExhaustiveDependencies: a file added while this is open joins the page's items, and the list is asked for again.
	useEffect(() => {
		const control = new AbortController();
		const t = setTimeout(
			() =>
				loadMedia(new URLSearchParams({ q: query }).toString(), control.signal).then(
					(page) => setFound(page.items),
					() => undefined,
				),
			120,
		);
		return () => {
			clearTimeout(t);
			control.abort();
		};
	}, [query, props.items.length]);
	return (
		<Dialog className="picker" label={`Attach to ${props.chapter}`} onClose={props.onClose}>
			<header>
				<h2>Attach to {props.chapter}</h2>
				<button type="button" className="icon-button" aria-label="Done" title="Done" onClick={props.onClose}>
					<Close />
				</button>
			</header>
			<div className="narrow">
				<input
					type="search"
					className="search"
					placeholder="Search media"
					aria-label="Search media"
					autoFocus
					value={query}
					onChange={(event) => setQuery(event.target.value)}
				/>
				<FileButton onFiles={props.onFiles} />
			</div>
			{problem ? (
				<p className="problem" role="alert">
					{problem}
				</p>
			) : null}
			<div className="tiles">
				{found?.map((item) => (
					<button
						key={item.id}
						type="button"
						className="tile"
						aria-pressed={on.has(item.id)}
						onClick={() => setAttached(!on.has(item.id), item.id, props.book, props.chapter).then(props.onChanged, (error: Error) => setProblem(error.message))}
					>
						<Face item={item} />
					</button>
				))}
			</div>
			{found && !found.length ? <p className="empty">Nothing matches</p> : null}
		</Dialog>
	);
}

export interface Plate {
	id: string;
	caption: string;
}

/** The pictures of a page, one at a time and as large as the window. */
export function Lightbox({ plates, start, onClose }: { plates: Plate[]; start: number; onClose: () => void }) {
	const [at, setAt] = useState(start);
	/** Drawn near: how wide, and the point that was pressed, as a share of the picture's width and height. */
	const [near, setNear] = useState<{ width: number; x: number; y: number } | null>(null);
	const stage = useRef<HTMLDivElement>(null);
	const touch = useRef<{ x: number; y: number } | null>(null);
	const nav = useNav();
	const plate = plates[at]!;
	const step = (by: number): void => {
		setNear(null);
		setAt((n) => (n + by + plates.length) % plates.length);
	};
	const zoom = (x?: number, y?: number): void => {
		const img = stage.current?.querySelector("img");
		if (near || !img) {
			setNear(null);
			return;
		}
		const box = img.getBoundingClientRect();
		const [across, down] = [img.naturalWidth || 4, img.naturalHeight || 3];
		const scale = Math.min(box.width / across, box.height / down);
		const part = (at: number | undefined, from: number, room: number, size: number): number =>
			at === undefined || !size ? 0.5 : Math.min(1, Math.max(0, (at - from - (room - size) / 2) / size));
		setNear({
			width: Math.round(across * scale * 2.5),
			x: part(x, box.left, box.width, across * scale),
			y: part(y, box.top, box.height, down * scale),
		});
	};
	// What was pressed stays in the middle of the window.
	useLayoutEffect(() => {
		const el = stage.current;
		if (near && el) el.scrollTo(near.x * el.scrollWidth - el.clientWidth / 2, near.y * el.scrollHeight - el.clientHeight / 2);
	}, [near]);
	const large = `/media/${plate.id}/large`;
	return (
		<Dialog className="lightbox" label={plate.caption} onClose={onClose}>
			<figure
				onKeyDown={(event) => {
					if (event.key === "ArrowRight") step(1);
					if (event.key === "ArrowLeft") step(-1);
					if (event.key === "+" || event.key === "-") zoom();
				}}
			>
				{/* biome-ignore lint/a11y/useKeyWithClickEvents: + and - do the same from the keyboard. */}
				{/* biome-ignore lint/a11y/noStaticElementInteractions: as above. */}
				<div
					className="stage"
					ref={stage}
					data-near={near ? "" : undefined}
					onClick={(event) => zoom(event.clientX, event.clientY)}
					onTouchStart={(event) => {
						const finger = event.touches.length === 1 && !near ? event.touches[0] : null;
						touch.current = finger ? { x: finger.clientX, y: finger.clientY } : null;
					}}
					onTouchEnd={(event) => {
						const [from, to] = [touch.current, event.changedTouches[0]];
						touch.current = null;
						if (!from || !to || (window.visualViewport?.scale ?? 1) > 1.05) return;
						const [dx, dy] = [to.clientX - from.x, to.clientY - from.y];
						if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy) && plates.length > 1) step(dx < 0 ? 1 : -1);
					}}
				>
					<img
						key={plate.id}
						// Near, it is the file itself. The smaller copy stands in for a type the browser does not draw.
						src={near ? `/media/${plate.id}/file` : large}
						alt={plate.caption}
						style={near ? { width: near.width } : undefined}
						onError={(event) => {
							if (!event.currentTarget.src.endsWith(large)) event.currentTarget.src = large;
						}}
					/>
				</div>
				<figcaption>
					{plates.length > 1 ? (
						<button type="button" className="icon-button" aria-label="Previous picture" onClick={() => step(-1)}>
							<ChevronLeft />
						</button>
					) : null}
					<a
						href={itemHref(plate.id)}
						onClick={(event) => {
							event.preventDefault();
							onClose();
							nav.go({ list: { kind: "media", q: "", in: "", type: "" }, media: plate.id });
						}}
					>
						{plate.caption}
					</a>
					{plates.length > 1 ? (
						<button type="button" className="icon-button" aria-label="Next picture" onClick={() => step(1)}>
							<ChevronRight />
						</button>
					) : null}
					<button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
						<Close />
					</button>
				</figcaption>
			</figure>
		</Dialog>
	);
}

/** Takes files dropped or pasted anywhere, says where they will go, and shows how far they have got. */
export function Intake({ where, onFiles, progress, onClear }: { where: string; onFiles: (files: Picked[]) => void; progress: Progress; onClear: () => void }) {
	const [over, setOver] = useState(false);
	useEffect(() => {
		// A drag enters and leaves every element it crosses; it has left the window when it has left them all.
		let depth = 0;
		const holds = (event: DragEvent): boolean => Boolean(event.dataTransfer?.types.includes("Files"));
		const enter = (event: DragEvent): void => {
			if (holds(event) && ++depth === 1) setOver(true);
		};
		const leave = (event: DragEvent): void => {
			if (holds(event) && --depth <= 0) {
				depth = 0;
				setOver(false);
			}
		};
		const move = (event: DragEvent): void => {
			if (holds(event)) event.preventDefault();
		};
		const drop = (event: DragEvent): void => {
			if (!holds(event)) return;
			event.preventDefault();
			depth = 0;
			setOver(false);
			dropped(event.dataTransfer!).then(onFiles, () => undefined);
		};
		const paste = (event: ClipboardEvent): void => {
			const files = [...(event.clipboardData?.files ?? [])];
			if (!files.length || (event.target as HTMLElement).closest?.("input, textarea")) return;
			event.preventDefault();
			onFiles(picked(files));
		};
		addEventListener("dragenter", enter);
		addEventListener("dragleave", leave);
		addEventListener("dragover", move);
		addEventListener("drop", drop);
		addEventListener("paste", paste);
		return () => {
			removeEventListener("dragenter", enter);
			removeEventListener("dragleave", leave);
			removeEventListener("dragover", move);
			removeEventListener("drop", drop);
			removeEventListener("paste", paste);
		};
	}, [onFiles]);

	const { total, done, held, failed } = progress;
	const added = done - failed.length - held;
	return (
		<>
			{over ? <div className="drop">{where}</div> : null}
			{total ? (
				<div className="tray" role="status">
					<p>
						{done < total
							? `Adding ${done + 1} of ${total}`
							: [added ? `${added} added` : "", held ? `${held} already here` : "", failed.length ? `${failed.length} not added` : ""]
									.filter(Boolean)
									.join(", ")}
						{done === total ? (
							<button type="button" className="icon-button small" aria-label="Dismiss" onClick={onClear}>
								<Close />
							</button>
						) : null}
					</p>
					{failed.map(({ name, why }) => (
						<p key={name} className="problem">
							{name}: {why}
						</p>
					))}
				</div>
			) : null}
		</>
	);
}
