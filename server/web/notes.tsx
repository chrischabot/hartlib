// The facts behind a note marker. On a wide screen they open in a popover beside the marker; on a phone,
// in a sheet that rises from the bottom and can be pulled back down.
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cachedFact, loadExcerpt, loadFacts } from "./api";
import { longDate } from "./format";
import { Close, Context, External } from "./icons";
import type { Excerpt, Fact } from "./types";

const STATUS: Record<string, string> = { checked: "Checked", proposed: "Proposed", contested: "Contested", retired: "Retired" };

function FactCard({ fact }: { fact: Fact }) {
	const status = fact.status === "proposed" && fact.returned ? "returned" : fact.status;
	return (
		<article className="fact">
			<p className="fact-status">
				<span className={`status status-${status}`}>{status === "returned" ? "Returned" : (STATUS[status] ?? status)}</span>
				<span>{fact.label.replace(/_/g, " ")}</span>
				<span className="mono">{fact.id}</span>
			</p>
			<p className="fact-text">{fact.text}</p>
			{fact.evidence.map((e) => (
				<Evidence key={`${e.source}:${e.quote?.slice(0, 40) ?? ""}`} item={e} />
			))}
			{fact.derivedFrom?.length ? (
				<p className="fact-more">
					Derived from <span className="mono">{fact.derivedFrom.join(", ")}</span>
				</p>
			) : null}
			{fact.searched ? <p className="fact-more">{fact.searched}</p> : null}
			{fact.successors?.length ? (
				<p className="fact-more">
					Replaced by <span className="mono">{fact.successors.join(", ")}</span>
				</p>
			) : null}
		</article>
	);
}

function Evidence({ item }: { item: Fact["evidence"][number] }) {
	const [excerpt, setExcerpt] = useState<Excerpt | null | undefined>(undefined);
	const [open, setOpen] = useState(false);
	const toggle = (): void => {
		setOpen((o) => !o);
		if (excerpt === undefined && item.source && item.quote) loadExcerpt(item.source, item.quote).then(setExcerpt, () => setExcerpt(null));
	};
	return (
		<figure className="evidence">
			{item.hidden ? (
				<p className="fact-more">The passage is withheld.</p>
			) : open && excerpt ? (
				<blockquote className="excerpt">
					{excerpt.before}
					<mark>{excerpt.match}</mark>
					{excerpt.after}
				</blockquote>
			) : (
				<blockquote>{item.quote}</blockquote>
			)}
			<figcaption>
				<span className="evidence-source">
					{item.url ? (
						<a href={item.url} target="_blank" rel="noreferrer">
							{item.title || item.host}
						</a>
					) : (
						<span>{item.title}</span>
					)}
					<span className="evidence-meta">
						{[item.host, item.captured ? longDate(item.captured) : "", item.specimen ? "specimen" : ""].filter(Boolean).join(" · ")}
					</span>
				</span>
				{item.quote && !item.hidden ? (
					<button
						type="button"
						className="icon-button small"
						aria-pressed={open}
						aria-label={open ? "Show the quotation only" : "Show the passage in the stored copy"}
						title={open ? "Quotation only" : "In context"}
						onClick={toggle}
					>
						<Context />
					</button>
				) : null}
				{item.url ? (
					<a className="icon-button small" href={item.url} target="_blank" rel="noreferrer" aria-label="Open the original" title="Open the original">
						<External />
					</a>
				) : null}
			</figcaption>
			{open && excerpt === null ? <p className="fact-more">The passage was not found in the stored copy.</p> : null}
		</figure>
	);
}

const GAP = 8;
const WIDTH = 420;

export function Notes({ ids, anchor, onClose }: { ids: string[]; anchor: HTMLElement; onClose: () => void }) {
	const [facts, setFacts] = useState<Fact[]>(() => ids.map(cachedFact).filter((f): f is Fact => Boolean(f)));
	const [closing, setClosing] = useState(false);
	const panel = useRef<HTMLDivElement>(null);
	const [sheet] = useState(() => matchMedia("(max-width: 759px)").matches);
	const [place, setPlace] = useState<{ top?: number; bottom?: number; left: number; origin: string; max: number } | null>(null);
	const drag = useRef<{ y: number; t: number; dy: number; v: number } | null>(null);

	useEffect(() => {
		let live = true;
		if (facts.length < ids.length)
			loadFacts(ids).then(
				(list) => live && setFacts(list),
				() => undefined,
			);
		return () => {
			live = false;
		};
	}, [ids, facts.length]);

	const close = useCallback(() => {
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) onClose();
		else setClosing(true);
	}, [onClose]);

	// The popover sits below the marker, or above it when there is more room there, and never leaves the reading pane.
	useLayoutEffect(() => {
		if (sheet) return;
		const measure = (): void => {
			const r = anchor.getBoundingClientRect();
			const pane = (anchor.closest(".reader") ?? document.body).getBoundingClientRect();
			const width = Math.min(WIDTH, pane.width - 24);
			const left = Math.max(pane.left + 12, Math.min(r.left + r.width / 2 - width / 2, pane.right - width - 12));
			const below = innerHeight - r.bottom - GAP - 12;
			const above = r.top - GAP - 12;
			const originX = `${Math.round(r.left + r.width / 2 - left)}px`;
			setPlace(
				below >= 280 || below >= above
					? { top: r.bottom + GAP, left, origin: `${originX} 0`, max: below }
					: { bottom: innerHeight - r.top + GAP, left, origin: `${originX} 100%`, max: above },
			);
		};
		measure();
		const scroller = anchor.closest(".reader-scroll");
		scroller?.addEventListener("scroll", close, { passive: true });
		addEventListener("resize", close);
		return () => {
			scroller?.removeEventListener("scroll", close);
			removeEventListener("resize", close);
		};
	}, [anchor, sheet, close]);

	useEffect(() => {
		const key = (e: KeyboardEvent): void => {
			if (e.key === "Escape") {
				e.stopPropagation();
				close();
			}
		};
		const outside = (e: PointerEvent): void => {
			if (!panel.current?.contains(e.target as Node) && e.target !== anchor) close();
		};
		anchor.setAttribute("aria-expanded", "true");
		addEventListener("keydown", key, true);
		if (!sheet) addEventListener("pointerdown", outside, true);
		panel.current?.focus({ preventScroll: true });
		return () => {
			anchor.removeAttribute("aria-expanded");
			removeEventListener("keydown", key, true);
			removeEventListener("pointerdown", outside, true);
			if (document.activeElement === document.body || panel.current?.contains(document.activeElement)) anchor.focus({ preventScroll: true });
		};
	}, [anchor, sheet, close]);

	// Pull the sheet down by its top edge; it follows the finger and closes if thrown or pulled past a third.
	const onPointerDown = (e: ReactPointerEvent): void => {
		if (!sheet) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		drag.current = { y: e.clientY, t: e.timeStamp, dy: 0, v: 0 };
		panel.current!.style.transition = "none";
	};
	const onPointerMove = (e: ReactPointerEvent): void => {
		const d = drag.current;
		if (!d) return;
		const raw = e.clientY - d.y;
		// Upward pulls meet growing resistance; downward pulls follow the finger exactly.
		const dy = raw < 0 ? -((-raw * 0.55 * 80) / (80 + 0.55 * -raw)) : raw;
		const dt = Math.max(1, e.timeStamp - d.t);
		d.v = 0.8 * ((dy - d.dy) / dt) * 1000 + 0.2 * d.v;
		d.dy = dy;
		d.t = e.timeStamp;
		panel.current!.style.transform = `translateY(${dy}px)`;
	};
	const onPointerUp = (): void => {
		const d = drag.current;
		drag.current = null;
		if (!d || !panel.current) return;
		const height = panel.current.offsetHeight;
		// Where the sheet would come to rest if it kept its momentum.
		const projected = d.dy + ((d.v / 1000) * 0.998) / (1 - 0.998);
		panel.current.style.transition = "";
		if (projected > height / 3) {
			panel.current.style.transform = "translateY(100%)";
			setClosing(true);
		} else {
			panel.current.style.transform = "";
		}
	};

	const style =
		sheet || !place
			? undefined
			: {
					top: place.top,
					bottom: place.bottom,
					left: place.left,
					maxHeight: place.max,
					transformOrigin: place.origin,
					width: Math.min(WIDTH, innerWidth - 24),
				};

	return (
		<>
			{sheet ? <div className={`scrim${closing ? " closing" : ""}`} onClick={close} aria-hidden="true" /> : null}
			<div
				ref={panel}
				className={`${sheet ? "sheet" : "popover"}${closing ? " closing" : ""}`}
				style={sheet ? undefined : { ...style, visibility: place ? undefined : "hidden" }}
				role="dialog"
				aria-label={`${ids.length} ${ids.length === 1 ? "fact" : "facts"}`}
				tabIndex={-1}
				onAnimationEnd={(e) => {
					if (closing && e.target === e.currentTarget) onClose();
				}}
				onTransitionEnd={(e) => {
					if (closing && sheet && e.target === e.currentTarget) onClose();
				}}
			>
				{sheet ? (
					<div className="sheet-grip" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
						<span />
						<button type="button" className="icon-button small" aria-label="Close" onClick={close}>
							<Close />
						</button>
					</div>
				) : null}
				<div className="facts">
					{facts.length ? facts.map((f) => <FactCard key={f.id} fact={f} />) : ids.map((id) => <div key={id} className="fact-loading" aria-hidden="true" />)}
				</div>
			</div>
		</>
	);
}
