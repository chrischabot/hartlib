import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, type MockInstance, test, vi } from "vitest";
import { App } from "../../web/app";
import type { Attached, Book, Boot, Fact, MediaDetail, MediaItem } from "../../web/types";

// The app as a reader meets it: rendered by the server, taken over by the browser, and used.
const book: Book = {
	id: "B0001",
	title: "Returns",
	kind: "study",
	edition: 2,
	date: "2026-12-01",
	lane: "claude",
	family: "anthropic",
	shelf: "Other studies",
	complete: true,
	chapters: [
		{ key: "abstract", title: "Abstract", preview: "In short.", edition: 1, date: "2026-12-01", facts: 0, html: "<p>In short.</p>" },
		{
			key: "pricing",
			title: "Pricing",
			preview: "It costs.",
			edition: 2,
			date: "2026-12-01",
			facts: 1,
			html: '<p>It costs 19.<button type="button" class="fn" data-f="F0001">1</button></p>',
		},
	],
};
const fact: Fact = {
	id: "F0001",
	text: "Plus costs 19 dollars.",
	status: "checked",
	label: "source_claim",
	attribution: "the shop",
	returned: false,
	date: "2026-12-01",
	evidence: [{ source: "S0001", title: "Plans", quote: "19 dollars a month", host: "shop.test" }],
};
const oven: MediaItem = { id: "M0001", title: "The oven", description: "", kind: "image", name: "oven.png", width: 40, height: 30, picture: true };
const plan: MediaItem = { id: "M0002", title: "The plan", description: "", kind: "document", name: "plan.pdf", picture: false };
const opened: MediaDetail = { ...oven, type: "image/png", size: "2 KB", collection: "", tags: [], added: "2026-12-01", lane: "owner", read: false, places: [] };
let attached: Attached;
const boot: Boot = {
	reader: "reader@example.com",
	scope: "owner",
	today: "2026-12-02",
	render: "r1",
	shelves: [
		{ name: "Other studies", books: [{ id: "B0001", title: "Returns", short: "Returns", kind: "study", edition: 2, date: "2026-12-01", fresh: true }] },
	],
	route: { list: { kind: "book", id: "B0001" }, book: "B0001" },
	book,
	marks: { baseline: 1, chapters: {} },
};

let root: Root;
/** React reports a page that differs from the server's, a missing key and the like only by logging them. */
let complaints: MockInstance<typeof console.error>;
const asked: string[] = [];
/** What was sent with a change, by its address. */
const sent: Record<string, unknown> = {};
const answers: Array<[RegExp, unknown]> = [
	[/^\/api\/facts\?ids=F0001$/, [fact]],
	[/^\/api\/marks$/, { ok: true }],
	[/^\/api\/book\/B0001/, book],
	[/^\/api\/media\?/, { items: [oven, plan], total: 2, collections: [{ name: "Field Notes", count: 2 }] }],
	[/^\/api\/media\/M0001$/, opened],
	[/^\/api\/(attach|detach)$/, { said: "done" }],
	[/^\/media\?/, { id: "M0001", held: false }],
	[/^\/api\/search\?q=cost/, [{ book: "B0001", bookTitle: "Returns", chapter: "Pricing", snippet: "It costs 19" }]],
];
const page = () => document.body.textContent ?? "";
const settle = () => act(() => vi.advanceTimersByTimeAsync(1000));
const click = async (found: Element | null | undefined) => {
	expect(found).toBeTruthy();
	act(() => void found!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
	await settle();
};
const link = (text: string) => [...document.querySelectorAll("a")].find((a) => a.textContent?.includes(text));

beforeEach(async () => {
	complaints = vi.spyOn(console, "error").mockImplementation(() => {});
	vi.useFakeTimers();
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	// Reduced motion, because a simulated page never finishes an animation.
	vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduced-motion"), addEventListener: () => {}, removeEventListener: () => {} }));
	vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
		asked.push(path);
		if (init?.body) sent[path] = init.body instanceof File ? init.body.name : JSON.parse(String(init.body));
		if (path === "/api/attached/B0001") return Response.json(attached);
		const found = answers.find(([address]) => address.test(path));
		return found ? Response.json(found[1]) : new Response("", { status: 404 });
	});
	asked.length = 0;
	attached = { "B0001/Pricing": [oven, plan] };
	history.replaceState(null, "", "/b/B0001");
	document.body.innerHTML = `<div id="root">${renderToString(<App boot={boot} />)}</div>`;
	const mismatch = vi.fn();
	await act(async () => {
		root = hydrateRoot(document.getElementById("root")!, <App boot={boot} />, { onRecoverableError: mismatch });
	});
	expect(mismatch, "the browser renders what the server sent").not.toHaveBeenCalled();
	expect(complaints.mock.calls, "React finds nothing to complain of").toEqual([]);
});
afterEach(() => {
	act(() => root.unmount());
	expect(complaints.mock.calls).toEqual([]);
	complaints.mockRestore();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

test("opening a chapter shows it, gives it an address, and marks it read", async () => {
	expect(document.querySelectorAll('.list [aria-label="Unread"]')).toHaveLength(1);
	await click(link("Pricing"));
	expect(document.querySelector("h1")?.textContent).toBe("Pricing");
	expect(location.pathname).toBe("/b/B0001/pricing");
	await act(() => vi.advanceTimersByTimeAsync(10_000));
	expect(asked).toContain("/api/marks");
	expect(document.querySelectorAll('.list [aria-label="Unread"]')).toHaveLength(0);
});

test("a note opens the evidence behind it, and Escape closes it", async () => {
	await click(link("Pricing"));
	await click(document.querySelector("button.fn"));
	expect(page()).toContain("Plus costs 19 dollars.");
	expect(page()).toContain("19 dollars a month");
	act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
	await settle();
	expect(page()).not.toContain("19 dollars a month");
});

test("the arrow keys move through the chapters, and slash goes to search", async () => {
	const press = async (key: string) => {
		act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
		await settle();
	};
	await press("ArrowDown");
	expect(document.querySelector("h1")?.textContent).toBe("Pricing");
	await press("ArrowUp");
	expect(document.querySelector("h1")?.textContent).toBe("Abstract");
	await press("/");
	expect(document.activeElement?.getAttribute("type")).toBe("search");
});

test("typing searches, and a hit opens beside the results", async () => {
	const field = document.querySelector<HTMLInputElement>('input[type="search"]')!;
	act(() => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "cost");
		field.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await settle();
	expect(document.querySelector(".list mark")?.textContent).toBe("cost");
	await click([...document.querySelectorAll(".list a")].find((a) => a.textContent?.includes("Pricing")));
	expect(location.pathname + location.search).toBe("/search/B0001/pricing?q=cost");
	expect(document.querySelector("h1")?.textContent).toBe("Pricing");
});

test("a click meant for a new tab is the browser's to handle", async () => {
	const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, metaKey: true });
	link("Pricing")!.addEventListener("click", (e) => e.stopPropagation(), { once: true });
	act(() => void link("Pricing")!.dispatchEvent(event));
	expect(document.querySelector("h1")?.textContent).toBe("Abstract");
});

test("a chapter shows what is attached to it, and a picture opens large without leaving the page", async () => {
	await click(link("Pricing"));
	expect([...document.querySelectorAll(".gallery .tile")].map((tile) => tile.textContent)).toEqual(["The oven", "PDFThe plan"]);
	await click(document.querySelector(".gallery a"));
	expect(document.querySelector(".lightbox img")?.getAttribute("src")).toBe("/media/M0001/large");
	expect(location.pathname).toBe("/b/B0001/pricing");
	await click(document.querySelector('.lightbox [aria-label="Close"]'));
	expect(document.querySelector(".lightbox")).toBeNull();
	await click(document.querySelector('[aria-label="Take The plan off this page"]'));
	expect(sent["/api/detach"]).toEqual({ media: "M0002", book: "B0001", chapter: "Pricing" });
});

test("the paperclip attaches media to the open chapter, and marks what is already there", async () => {
	await click(link("Pricing"));
	await click(document.querySelector('[aria-label="Attach pictures or files"]'));
	const pressed = () => [...document.querySelectorAll(".picker .tile")].map((choice) => choice.getAttribute("aria-pressed"));
	expect(pressed()).toEqual(["true", "true"]);
	attached = { "B0001/Pricing": [oven] };
	await click(document.querySelectorAll(".picker .tile")[1]);
	expect(pressed()).toEqual(["true", "false"]);
	attached = { "B0001/Pricing": [oven, plan] };
	await click(document.querySelectorAll(".picker .tile")[1]);
	expect(sent["/api/attach"]).toEqual({ media: "M0002", book: "B0001", chapter: "Pricing" });
	expect(pressed()).toEqual(["true", "true"]);
});

test("files dropped on a chapter are attached to it, folders and all, and hidden files are left", async () => {
	await click(link("Pricing"));
	const entry = (name: string) => ({ name, isFile: true, file: (done: (file: File) => void) => done(new File(["x"], name)) });
	const batches = [[entry("front.png"), entry(".DS_Store")], []];
	const folder = { name: "mara", isFile: false, createReader: () => ({ readEntries: (done: (list: unknown[]) => void) => done(batches.shift()!) }) };
	const drop = Object.assign(new Event("drop", { bubbles: true, cancelable: true }), {
		dataTransfer: { types: ["Files"], items: [entry("side.png"), folder].map((held) => ({ kind: "file", webkitGetAsEntry: () => held })) },
	});
	act(() => void document.body.dispatchEvent(drop));
	await settle();
	const sends = asked.filter((path) => path.startsWith("/media?"));
	expect(sends).toEqual(["/media?name=side.png&book=B0001&chapter=Pricing", "/media?name=front.png&book=B0001&chapter=Pricing&tags=mara"]);
	expect(page()).toContain("2 added");
});

test("a file is sent again while the library is busy", async () => {
	const answer = globalThis.fetch;
	let turns = 0;
	vi.stubGlobal("fetch", async (path: string, init?: RequestInit) =>
		path.startsWith("/media?") && ++turns < 3 ? new Response("The library is busy.", { status: 503 }) : answer(path, init),
	);
	const drop = Object.assign(new Event("drop", { bubbles: true, cancelable: true }), {
		dataTransfer: { types: ["Files"], items: [{ kind: "file", getAsFile: () => new File(["x"], "late.png") }] },
	});
	act(() => void document.body.dispatchEvent(drop));
	await act(() => vi.advanceTimersByTimeAsync(7000));
	expect(turns).toBe(3);
	expect(page()).toContain("1 added");
});

test("the media list opens an item, and narrowing keeps an address", async () => {
	await click(link("Media"));
	expect(location.pathname).toBe("/media");
	await click(link("The oven"));
	expect(location.pathname).toBe("/media/M0001");
	expect(document.querySelector("h1")?.textContent).toBe("The oven");
	const kind = document.querySelector('select[aria-label="Kind"]') as unknown as HTMLSelectElement;
	act(() => {
		kind.value = "image";
		kind.dispatchEvent(new Event("change", { bubbles: true }));
	});
	await settle();
	expect(location.pathname + location.search).toBe("/media/M0001?type=image");
	expect(asked.at(-1)).toContain("type=image");
});
