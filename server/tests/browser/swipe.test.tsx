import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useEdgeSwipe } from "../../web/swipe";

// A phone 400 pixels wide, with the app on its home screen. Each test changes what it needs to.
const WIDTH = 400;
let media: Record<string, boolean>;
let root: Root;
let back: ReturnType<typeof vi.fn<() => void>>;

function Panes({ depth }: { depth: number }) {
	const app = useRef<HTMLDivElement>(null);
	useEdgeSwipe(app, back);
	return (
		<div ref={app} data-depth={depth}>
			<nav className="shelves" />
			<section className="list" />
			<main className="reader" />
		</div>
	);
}

beforeEach(() => {
	vi.useFakeTimers();
	media = { "(display-mode: standalone)": true, "(max-width: 759px)": true };
	vi.stubGlobal("matchMedia", (query: string) => ({ matches: media[query] ?? false }));
	vi.stubGlobal("innerWidth", WIDTH);
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	back = vi.fn<() => void>();
	document.body.innerHTML = "<div id=root></div>";
	root = createRoot(document.getElementById("root")!);
});
afterEach(() => {
	act(() => root.unmount());
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const show = (depth = 2) => act(() => root.render(<Panes depth={depth} />));
const pane = (name: string) => document.querySelector<HTMLElement>(`.${name}`)!;
function send(type: string, x: number, y: number, at: number, more: PointerEventInit = {}): void {
	const event = new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "touch", clientX: x, clientY: y, ...more });
	Object.defineProperty(event, "timeStamp", { value: at });
	pane("reader").dispatchEvent(event);
}
/** A finger that goes from point to point, 16 ms apart unless it is slow, and lifts. */
function swipe(points: Array<[number, number]>, { step = 16, lift = true, ...more }: { step?: number; lift?: boolean } & PointerEventInit = {}): void {
	send("pointerdown", ...points[0]!, 0, more);
	points.slice(1).forEach(([x, y], i) => {
		send("pointermove", x, y, (i + 1) * step, more);
	});
	if (lift) send("pointerup", ...points.at(-1)!, points.length * step, more);
}
const across = (to: number, count = 10): Array<[number, number]> => Array.from({ length: count + 1 }, (_, i) => [5 + ((to - 5) * i) / count, 300]);

describe("a swipe from the left edge", () => {
	test("follows the finger and goes back when pulled past half way", () => {
		show();
		swipe(across(255), { step: 200, lift: false });
		expect(pane("reader").style.transform).toBe("translateX(250px)");
		expect(pane("list").style.visibility).toBe("visible");
		expect(back).not.toHaveBeenCalled();
		send("pointerup", 255, 300, 2200);
		expect(back).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(600);
		expect([pane("reader").style.transform, pane("list").style.transform, pane("list").style.visibility]).toEqual(["", "", ""]);
	});

	test("goes back when thrown, however short", () => {
		show();
		swipe(across(90, 5));
		expect(back).toHaveBeenCalledTimes(1);
	});

	test("returns when let go slowly before half way", () => {
		show();
		swipe(across(120), { step: 300 });
		expect(back).not.toHaveBeenCalled();
		expect(pane("reader").style.transform).toBe("");
	});

	test("from the list, uncovers the shelves", () => {
		show(1);
		swipe(across(255), { step: 200, lift: false });
		expect(pane("list").style.transform).toBe("translateX(250px)");
		expect(pane("shelves").style.visibility).toBe("visible");
	});
});

describe("is left alone", () => {
	const nothingMoved = () => {
		expect(back).not.toHaveBeenCalled();
		expect(pane("reader").style.transform).toBe("");
	};

	test("a scroll that starts at the edge", () => {
		show();
		swipe([
			[5, 300],
			[8, 330],
			[200, 340],
			[350, 340],
		]);
		nothingMoved();
	});

	test("a swipe that starts inside the page", () => {
		show();
		swipe([
			[60, 300],
			[200, 300],
			[380, 300],
		]);
		nothingMoved();
	});

	test("a mouse, and a second finger", () => {
		show();
		swipe(across(380), { pointerType: "mouse" });
		send("pointerdown", 5, 300, 0);
		send("pointermove", 300, 300, 16, { pointerId: 2 });
		send("pointerup", 300, 300, 32, { pointerId: 2 });
		nothingMoved();
	});

	test.each([
		["a browser tab, which has a swipe of its own", "(display-mode: standalone)", 2],
		["a wide screen, which shows every pane", "(max-width: 759px)", 2],
		["the shelves, with nothing beneath them", "", 0],
	])("%s", (_, query, depth) => {
		media[query] = false;
		show(depth);
		swipe(across(380));
		nothingMoved();
	});
});
