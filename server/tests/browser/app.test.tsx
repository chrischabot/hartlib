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
	chapters: [
		{ key: "abstract", title: "Abstract", preview: "In short.", edition: 1, date: "2026-12-01", facts: 0, html: "<p>In short.</p>" },
		{
			key: "pricing",
			title: "Pricing",
			preview: "It costs.",
			edition: 2,
			date: "2026-12-01",
			facts: 1,
			html: '<p><a href="/b/B0001/abstract">In short</a> <a href="/media/M0001/file">The file</a></p><p>It costs 19.<button type="button" class="fn" data-f="F0001">1</button></p>',
		},
	],
};
/** The book as the library sends it: an outline, with the words of the first chapter. */
const outline: Book = { ...book, chapters: book.chapters.map((chapter, i) => (i ? { ...chapter, html: undefined } : chapter)) };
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
const hearth: MediaItem = { ...oven, id: "M0004", title: "The hearth" };
const film: MediaItem = { id: "M0003", title: "The door", description: "", kind: "video", name: "door.mp4", picture: false };
const opened: MediaDetail = {
	...oven,
	type: "image/png",
	size: "2 KB",
	collection: "",
	tags: ["night"],
	added: "2026-12-01",
	lane: "owner",
	read: false,
	places: [],
};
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
	book: outline,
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
	[/^\/api\/book\/B0001/, outline],
	[/^\/api\/html\/B0001\/2\?c=pricing&/, { html: book.chapters[1]!.html }],
	[/^\/api\/media\?/, { items: [oven, plan, film, hearth], total: 4, collections: [{ name: "Field Notes", count: 3 }], tags: [{ name: "night", count: 2 }] }],
	[/^\/api\/media\/M0001$/, opened],
	[/^\/api\/media\/M0004$/, { ...opened, id: "M0004", title: "The hearth" }],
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

/** Opens the app at a page the server has made. */
async function openAt(address: string, page: Boot): Promise<void> {
	history.replaceState(null, "", address);
	document.body.innerHTML = `<div id="root">${renderToString(<App boot={page} />)}</div>`;
	const mismatch = vi.fn();
	await act(async () => {
		root = hydrateRoot(document.getElementById("root")!, <App boot={page} />, { onRecoverableError: mismatch });
	});
	expect(mismatch, "the browser renders what the server sent").not.toHaveBeenCalled();
	expect(complaints.mock.calls, "React finds nothing to complain of").toEqual([]);
}
const reopenAt = async (address: string, page: Boot): Promise<void> => {
	act(() => root.unmount());
	asked.length = 0;
	await openAt(address, page);
};
const type = (words: string): void => {
	const field = document.querySelector<HTMLInputElement>('input[type="search"]')!;
	act(() => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, words);
		field.dispatchEvent(new Event("input", { bubbles: true }));
	});
};
const asks = (address: RegExp): number => asked.filter((path) => address.test(path)).length;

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
	await openAt("/b/B0001", boot);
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
	type("cost");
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

test("a link in a chapter to another page opens it in place, and one to a file is the browser's", async () => {
	await click(link("Pricing"));
	await click(link("In short"));
	expect(location.pathname).toBe("/b/B0001/abstract");
	expect(document.querySelector("h1")?.textContent).toBe("Abstract");
	await click(link("Pricing"));
	const left = vi.fn((event: Event) => {
		expect(event.defaultPrevented).toBe(false);
		event.preventDefault();
	});
	document.addEventListener("click", left, { once: true });
	act(() => void link("The file")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
	expect(left).toHaveBeenCalled();
	expect(location.pathname).toBe("/b/B0001/pricing");
});

test("a picture seen large is drawn nearer when pressed, and a swipe brings the next", async () => {
	await click(link("Media"));
	await click(link("The oven"));
	await click(document.querySelector(".media-shown"));
	const picture = () => document.querySelector(".lightbox img")!.getAttribute("src");
	await click(document.querySelector(".stage"));
	expect(picture(), "the file itself").toBe("/media/M0001/file");
	await click(document.querySelector(".stage"));
	expect(picture()).toBe("/media/M0001/large");
	const swipe = async (from: number, to: number) => {
		const touch = (type: string, x: number) =>
			Object.assign(new Event(type, { bubbles: true }), {
				touches: type === "touchstart" ? [{ clientX: x, clientY: 0 }] : [],
				changedTouches: [{ clientX: x, clientY: 0 }],
			});
		act(() => void document.querySelector(".stage")!.dispatchEvent(touch("touchstart", from)));
		act(() => void document.querySelector(".stage")!.dispatchEvent(touch("touchend", to)));
		await settle();
	};
	await swipe(300, 280);
	expect(picture(), "a small movement is not a swipe").toBe("/media/M0001/large");
	await swipe(300, 100);
	expect(picture()).toBe("/media/M0004/large");
	await swipe(100, 300);
	expect(picture()).toBe("/media/M0001/large");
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
	const pressed = () => [...document.querySelectorAll(".picker .tile")].slice(0, 2).map((choice) => choice.getAttribute("aria-pressed"));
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
	const order = document.querySelector('select[aria-label="Order"]') as unknown as HTMLSelectElement;
	act(() => {
		order.value = "title";
		order.dispatchEvent(new Event("change", { bubbles: true }));
	});
	await settle();
	expect(location.search).toBe("?type=image&by=title");
	expect(document.querySelector(".tiles video")?.getAttribute("src")).toBe("/media/M0003/file#t=0.1");

	await click(document.querySelector(".media-shown"));
	expect(document.querySelector(".lightbox img")?.getAttribute("src")).toBe("/media/M0001/large");
	await click(document.querySelector('.lightbox [aria-label="Close"]'));
	await click(link("night"));
	expect(location.pathname + location.search, "a tag gathers what carries it").toBe("/media?tag=night");
	expect((document.querySelector('select[aria-label="Tag"]') as unknown as HTMLSelectElement).value).toBe("night");
});

test("a page that arrived complete asks for nothing again but the words of the next chapter", async () => {
	await act(() => vi.advanceTimersByTimeAsync(10_000));
	expect(asks(/^\/api\/(book|marks|search|shelves)/)).toBe(0);
	// Another test may have fetched it already, and then it is not fetched even once.
	const fetched = asks(/^\/api\/html/);
	expect(fetched).toBeLessThanOrEqual(1);
	await click(link("Pricing"));
	expect(page()).toContain("It costs 19.");
	expect(asks(/^\/api\/html/), "it was there before it was opened").toBe(fetched);
});

test("a tab whose shelves are older than the library asks once, and then rests", async () => {
	const parts = [{ id: "B0002", title: "Fees", edition: 4 }];
	const stale: Boot = {
		...boot,
		shelves: [{ name: "Other studies", books: [{ ...boot.shelves[0]!.books[0]!, version: 5 }] }],
		book: { ...outline, version: 6, parts },
	};
	answers.unshift([/^\/api\/book\/B0001\/5/, { ...outline, version: 6, parts }]);
	const idle = vi.fn((work: () => void) => setTimeout(work, 10));
	vi.stubGlobal("requestIdleCallback", idle);
	try {
		await reopenAt("/b/B0001", stale);
		await act(() => vi.advanceTimersByTimeAsync(20_000));
		expect(asks(/^\/api\/book/)).toBe(1);
		expect(idle.mock.calls.length, "nothing is set going again and again").toBeLessThan(4);
	} finally {
		answers.shift();
	}
});

test("a search that came with the page is not made again, and typing asks once it rests", async () => {
	const hit = { book: "B0001", bookTitle: "Returns", chapter: "Pricing", snippet: "It costs 19" };
	const media = { items: [oven], total: 1, collections: [], tags: [] };
	await reopenAt("/search?q=cost", { ...boot, book: undefined, marks: undefined, route: { list: { kind: "search", q: "cost" } }, hits: [hit], media });
	await settle();
	expect(asked).toEqual([]);
	for (const words of ["o", "ov", "ove", "oven"]) {
		type(words);
		await act(() => vi.advanceTimersByTimeAsync(200));
	}
	await settle();
	expect([asks(/^\/api\/search/), asks(/^\/api\/media\?/)]).toEqual([1, 1]);
	expect(asked.at(-1)).toContain("oven");
	type("炉火");
	await act(() => vi.advanceTimersByTimeAsync(600));
	expect(asks(/^\/api\/search/), "two characters wait longer").toBe(1);
	await settle();
	expect(asks(/^\/api\/search/), "and are asked for all the same").toBe(2);
});

test("a pointer that only passes over a link fetches nothing, and one that rests does", async () => {
	act(() => root.unmount());
	const shelf = [...boot.shelves[0]!.books, { ...boot.shelves[0]!.books[0]!, id: "B0009", title: "Fares", short: "Fares" }];
	await openAt("/b/B0001", { ...boot, shelves: [{ name: "Other studies", books: shelf }] });
	const over = (kind: string) => act(() => void link("Fares")!.dispatchEvent(new PointerEvent(kind, { bubbles: true })));
	over("pointerover");
	await act(() => vi.advanceTimersByTimeAsync(50));
	over("pointerout");
	await settle();
	expect(asks(/B0009/)).toBe(0);
	over("pointerover");
	await settle();
	expect(asks(/^\/api\/book\/B0009/)).toBe(1);
});

test("an item saved is shown as it came back, and items leafed past are not fetched", async () => {
	await click(link("Media"));
	await click(link("The oven"));
	await click([...document.querySelectorAll("button")].find((button) => button.textContent === "Describe it"));
	asked.length = 0;
	act(() => void document.querySelector("form.about")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
	await settle();
	expect(sent["/api/media/M0001"]).toMatchObject({ title: "The oven" });
	expect(asks(/^\/api\/media\/M0001$/), "the save itself").toBe(1);
	asked.length = 0;
	const press = () => act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })));
	for (let i = 0; i < 3; i++) press();
	await settle();
	expect(location.pathname).toBe("/media/M0004");
	expect(asks(/^\/api\/media\/M000[23]$/)).toBeLessThanOrEqual(1);
	expect(document.querySelector("h1")?.textContent).toBe("The hearth");
});
