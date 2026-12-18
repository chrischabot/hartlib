import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { safeNext } from "../../src/reader/auth";
import { parseRoute, routeHref, slug } from "../../web/route";
import type { Route } from "../../web/types";

const book = fc.integer({ min: 0, max: 99999 }).map((n) => `B${String(n).padStart(4, "0")}`);
const chapter = fc.string({ minLength: 1, maxLength: 40 }).map(slug);
const query = fc
	.string({ maxLength: 40 })
	.map((q) => q.trim())
	.filter((q) => q.isWellFormed());

describe("reading-room addresses", () => {
	const open = fc.oneof(fc.constant({}), fc.record({ book }), fc.record({ book, chapter }));
	const media = fc.integer({ min: 0, max: 99999 }).map((n) => `M${String(n).padStart(4, "0")}`);
	const route: fc.Arbitrary<Route> = fc.oneof(
		fc.constant<Route>({ list: { kind: "latest" }, top: true }),
		open.map((o): Route => ({ list: { kind: "latest" }, ...o })),
		fc.tuple(query, open).map(([q, o]): Route => ({ list: { kind: "search", q }, ...o })),
		fc.tuple(query, query, fc.constantFrom("", "image", "document"), query, fc.boolean(), fc.option(media, { nil: undefined })).map(
			([q, within, type, tag, sorted, id]): Route => ({
				list: { kind: "media", q, in: within, type, ...(tag ? { tag } : {}), ...(sorted ? { by: "title" } : {}) },
				...(id ? { media: id } : {}),
			}),
		),
		fc.tuple(book, fc.option(chapter, { nil: undefined })).map(([id, c]): Route => ({ list: { kind: "book", id }, book: id, chapter: c })),
	);

	test("every address the app makes opens what it was made for", () => {
		fc.assert(
			fc.property(route, (r) => {
				const url = new URL(routeHref(r), "https://library.test");
				expect(parseRoute(url.pathname, url.search)).toEqual(r);
			}),
		);
	});

	test("a malformed address is not found rather than an error", () => {
		fc.assert(
			fc.property(fc.webPath(), fc.constantFrom("", "%", "%E0%A4%A", "/b/B0001/%zz"), (path, tail) => {
				expect(() => parseRoute(path + tail, "")).not.toThrow();
			}),
		);
		expect(parseRoute("/b/B0001/%E0%A4%A", "")).toBeNull();
	});
});

test("a chapter's address is made of its letters and digits", () => {
	expect(slug("  What\u2019s new \u2014 caf\u00e9 & 3 more!  ")).toBe("what-s-new-cafe-3-more");
	expect(slug("\u9000\u8d27")).toBe("chapter");
	expect(slug("x".repeat(200))).toHaveLength(80);
});

test("only the app's own addresses are its own", () => {
	for (const path of ["/b", "/b/B0001/a/b", "/b/xB0001", "/b/B0001x", "/latest/nobook", "/other", "/b/shelves", "/media/B0001", "/media/M0001/x"])
		expect(parseRoute(path, ""), path).toBeNull();
});

describe("safeNext keeps a sign-in on this site", () => {
	const site = "https://library.test";

	test("whatever next says, the browser stays on the library's origin", () => {
		const piece = fc.constantFrom("/", "\\", "\t", "\n", "\r", " ", ".", "@", ":", "evil.test", "https:", "b", "?", "#");
		fc.assert(
			fc.property(fc.array(piece, { maxLength: 8 }), (pieces) => {
				const next = safeNext(`/${pieces.join("")}`);
				expect(new URL(next, site).origin).toBe(site);
				expect(next, "a header cannot carry a line break").not.toMatch(/[\r\n]/);
			}),
			{ numRuns: 2000, examples: [[["/", "evil.test"]], [["\\", "evil.test"]], [["\t", "/", "evil.test"]]] },
		);
	});

	test("a real address is kept", () => {
		expect(safeNext("/b/B0058/pricing?q=a%20b")).toBe("/b/B0058/pricing?q=a%20b");
		expect(safeNext(null)).toBe("/");
	});
});
