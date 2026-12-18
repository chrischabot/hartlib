// On a phone, in the home-screen app, a swipe from the left edge pulls the top screen back to reveal the
// one beneath, following the finger, and goes back if thrown or pulled past half way. In a browser tab the
// browser's own edge swipe does this, so the app leaves it alone there.
import { type RefObject, useEffect } from "react";

/** Where a release at this velocity would come to rest, as iOS projects scroll momentum. */
const project = (velocity: number, rate = 0.998): number => ((velocity / 1000) * rate) / (1 - rate);

export function useEdgeSwipe(app: RefObject<HTMLDivElement | null>, back: () => void): void {
	useEffect(() => {
		const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
		const root = app.current;
		if (!standalone || !root) return;
		let drag: { id: number; x: number; y: number; t: number; v: number; dx: number; on: boolean; pane: HTMLElement; under: HTMLElement } | null = null;

		const down = (e: PointerEvent): void => {
			if (e.pointerType !== "touch" || e.clientX > 24 || (e.target as Element).closest?.("dialog") || !matchMedia("(max-width: 759px)").matches) return;
			const depth = Number(root.dataset.depth);
			if (!depth) return;
			const pane = root.querySelector<HTMLElement>(depth === 2 ? ".reader" : ".list");
			const under = root.querySelector<HTMLElement>(depth === 2 ? ".list" : ".shelves");
			if (pane && under) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0, dx: 0, on: false, pane, under };
		};
		const move = (e: PointerEvent): void => {
			if (!drag || e.pointerId !== drag.id) return;
			const dx = e.clientX - drag.x;
			if (!drag.on) {
				// Wait for ten pixels of travel, then commit to a direction: mostly vertical is a scroll, not a swipe.
				if (Math.abs(e.clientY - drag.y) > 10 && Math.abs(e.clientY - drag.y) > dx) {
					drag = null;
					return;
				}
				if (dx < 10) return;
				drag.on = true;
				root.dataset.dragging = "";
				drag.under.style.visibility = "visible";
			}
			const x = Math.max(0, dx);
			const dt = Math.max(1, e.timeStamp - drag.t);
			drag.v = 0.8 * (((x - drag.dx) / dt) * 1000) + 0.2 * drag.v;
			drag.dx = x;
			drag.t = e.timeStamp;
			drag.pane.style.transform = `translateX(${x}px)`;
			drag.under.style.transform = `translateX(${-30 + (30 * x) / innerWidth}%)`;
		};
		const up = (e: PointerEvent): void => {
			if (!drag || e.pointerId !== drag.id) return;
			const { pane, under, on, dx, v } = drag;
			drag = null;
			if (!on) return;
			delete root.dataset.dragging;
			const commit = dx + project(v) > innerWidth / 2;
			// The panes travel from where the finger left them to where they belong, then hand back to the stylesheet.
			pane.style.transform = commit ? "translateX(100%)" : "";
			under.style.transform = commit ? "translateX(0)" : "";
			const done = (): void => {
				pane.style.transform = "";
				under.style.transform = "";
				under.style.visibility = "";
			};
			if (commit) {
				back();
				pane.addEventListener("transitionend", done, { once: true });
				setTimeout(done, 600);
			} else {
				under.addEventListener("transitionend", () => (under.style.visibility = ""), { once: true });
			}
		};
		root.addEventListener("pointerdown", down, { passive: true });
		addEventListener("pointermove", move, { passive: true });
		addEventListener("pointerup", up);
		addEventListener("pointercancel", up);
		return () => {
			root.removeEventListener("pointerdown", down);
			removeEventListener("pointermove", move);
			removeEventListener("pointerup", up);
			removeEventListener("pointercancel", up);
		};
	}, [app, back]);
}
