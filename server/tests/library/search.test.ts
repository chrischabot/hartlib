import { expect, test } from "vitest";
import { reindex } from "../../src/admin";
import { reviewFact } from "../../src/fact-review";
import { search } from "../../src/search";
import { attachPart } from "../../src/volumes";
import { LANES, library } from "./harness";

const { claude, companion } = LANES;
const it = library();

test("a chapter named for the question beats repeated passages in a survey, even with one result", async () => {
	const survey = await it.book("Publisher survey", "## Offices\n\nA product launch at head office.");
	const guide = await it.book("How to launch a product", "## Product launch through video\n\nChoose what to demonstrate.");
	await it.settled();
	const mention = [...it.search.held].find(([key, content]) => key.startsWith(`book-${survey}.`) && content.includes("head office"))![0];
	it.search.answer = Array(12).fill(mention);
	const reply = await search(it.env, companion, { query: "product launch", limit: 1 });
	expect(reply).toMatch(new RegExp(`^${guide} .*\\n    chapter "Product launch through video"`));
});

test("multiple chunks of one chapter count once against a chapter found by both indexes", async () => {
	const book = await it.book("Waterworks", "## East\n\nOak floodgates.\n\n## West\n\nThe sluice is made of wood.");
	await it.settled();
	const key = (passage: string) => [...it.search.held].find(([id, text]) => id.startsWith(`book-${book}.`) && text.includes(passage))![0];
	it.search.answer = [key("wood"), key("wood"), key("wood"), key("Oak")];
	const reply = await search(it.env, claude, { query: "oak floodgates", kinds: ["book"], limit: 1 });
	expect(reply).toContain('chapter "East"');
});

test("a question can name the volume and a part whose new title has no indexed passage", async () => {
	const whole = await it.book("Estuary field guide", "## Overview\n\nWhich birds visit the salt marsh?");
	const part = await it.book("Birds", "## In spring\n\nAvocets nest here.");
	await attachPart(it.env, claude, { book: whole, part, title: "Salt marsh birds" });
	it.search.answer = [];
	const query = "estuary salt marsh";
	expect(await search(it.env, companion, { query, kinds: ["book"], limit: 1 })).toMatch(new RegExp(`^${part} .*a part of ${whole}.*Salt marsh birds`));
	expect(await search(it.env, companion, { query, kinds: ["fact"] })).not.toContain(part);
	expect(await search(it.env, companion, { query: "Estuary field guide", limit: 1 })).toMatch(new RegExp(`^${whole} `));
});

test("a project or subject name opens the main work before chapters mentioning it", async () => {
	const overview = await it.book("Larkspur field guide", "## 2. Field guide to nesting\n\nWatch the trees.");
	const subject = await it.book("Garden birds", "## Nesting\n\nWatch the hedge.");
	await it.book("Cooking with Larkspur", "## First dinner in Larkspur\n\nGarden bird survey.\n\n## Garden bird counts\n\nAt dusk.");
	it.search.answer = [];
	expect(await search(it.env, companion, { query: "field guide", limit: 1 })).toContain('chapter "2. Field guide to nesting"');
	for (const [query, id] of [
		["Larkspur", overview],
		["garden bird", subject],
	] as const) {
		expect(await search(it.env, companion, { query, limit: 1 })).toMatch(new RegExp(`^${id} `));
	}
});

test("separate books get a turn and each chapter stays under its own book", async () => {
	const one = await it.book("Orchard calendar", "## Orchard calendar in May\n\nThin the apples.\n\n## Orchard calendar in June\n\nCheck the pears.");
	const two = await it.book("Horticulture", "## Seasons\n\nKeep an orchard calendar.");
	it.search.answer = [];
	const args = { query: "orchard calendar", kinds: ["book"] };
	const pair = await search(it.env, companion, { ...args, limit: 2 });
	expect(pair.match(/^B\d+/gm)).toEqual([one, two]);
	const all = await search(it.env, companion, args);
	const [first, second] = all.split(`${two}  book`);
	expect(first).toContain('chapter "Orchard calendar in June"');
	expect(second).toContain('chapter "Seasons"');
	expect(second).not.toContain("Orchard calendar in May");
});

test("a record found only by its meaning is listed beside those found by words", async () => {
	const worded = await it.fact("The parcel is collected by a courier.");
	const meant = await it.fact("A van fetches the box from your door.");
	it.search.answer = [`fact-${meant}.md`, `fact-${worded}.md`];
	const found = await search(it.env, claude, { query: "courier parcel", kinds: ["fact"] });
	expect(found).toContain(worded);
	expect(found).toContain(meant);
});

test("what the catalogue no longer serves is not served by the other index either", async () => {
	const retired = await it.fact("The heron lands at dawn.");
	await reviewFact(it.env, claude, { fact: retired, retire: "redundant" });
	const specimen = await it.source("Heron instructions for a model.");
	await it.env.DB.prepare("UPDATE sources SET specimen = 1 WHERE id = ?").bind(specimen).run();
	it.search.answer = [`fact-${retired}.md`, `source-${specimen}.md`, "fact-F9999.md", "notes/other.txt"];
	expect(await search(it.env, companion, { query: "something else entirely" })).toBe("no matching records for: something else entirely");
});

test("a search without its second index says it is partial", async () => {
	const fact = await it.fact("Bitterns boom in spring.");
	it.search.answer = new Error("unreachable");
	const found = await search(it.env, claude, { query: "Bitterns boom" });
	expect(found).toContain(fact);
	expect(found).toContain("Partial search: semantic index unavailable");
});

test("short words and Chinese are found, and wildcards are only characters", async () => {
	const fact = await it.fact("退货 takes 3 days.", { label: "source_claim" });
	expect(await search(it.env, claude, { query: "退货" })).toContain(fact);
	expect(await search(it.env, claude, { query: "%%" })).not.toContain("F0");
});

test("the index by meaning is rebuilt from the catalogue, page by page", async () => {
	it.search.held.clear();
	const total = (await it.row<{ n: number }>("SELECT count(*) AS n FROM facts WHERE status != 'retired'"))!.n;
	let after: string | null = "";
	let indexed = 0;
	while (after !== null) {
		const page: Awaited<ReturnType<typeof reindex>> = await reindex(it.env, "fact", after, 2);
		indexed += page.indexed;
		after = page.next;
	}
	expect(indexed).toBe(total);
	expect(it.search.held.size).toBe(total);
	const { SEARCH: _absent, ...without } = it.env;
	expect(await reindex(without, "fact", "", 2)).toMatchObject({ indexed: 0, error: "no semantic index is bound" });
});

test("a number too short for the index is held to the word before it", async () => {
	const [wanted, other] = [await it.fact("Chapter 35 is set in the salt marsh."), await it.fact("Chapter 12 is set in the salt marsh, with 35 geese.")];
	const reply = await search(it.env, claude, { query: "chapter 35", kinds: ["fact"] });
	expect(reply.indexOf(wanted)).toBeGreaterThan(-1);
	expect(reply.indexOf(wanted)).toBeLessThan(reply.indexOf(other));
	expect(await search(it.env, claude, { query: "salt marsh, chapter 35?", kinds: ["fact"] })).toMatch(new RegExp(`^${wanted}`));
	expect(await search(it.env, claude, { query: "35" }), "a number alone is found inside others, and the reply says so").toContain('"35" is too short');
});

test("an index by meaning that does not answer is not waited for", async () => {
	const fact = await it.fact("Curlews probe the mud.");
	const slow = { ...it.env, SEARCH: { ...it.search, search: () => new Promise<never>(() => undefined) } } as unknown as typeof it.env;
	const reply = await search(slow, claude, { query: "Curlews probe" });
	expect(reply).toContain(fact);
	expect(reply).toContain("Partial search: semantic index unavailable");
});

test("a chapter found by its meaning is named, and a search for one kind asks for that kind alone", async () => {
	const book = await it.book("Ovens", "## Bricks\n\nFired clay holds the heat.\n\n## Doors\n\nIron, mostly.");
	await it.settled();
	const item = [...it.search.held].find(([key, content]) => key.startsWith(`book-${book}.`) && content.includes("Fired clay"))![0];
	it.search.answer = [item];
	expect(await search(it.env, claude, { query: "what keeps warmth", kinds: ["book"] })).toMatch(new RegExp(`${book} [\\s\\S]*chapter "Bricks": .*Fired clay`));
	expect(it.search.asked.at(-1)).toMatchObject({ retrieval: { filters: { filename: { $gte: "book-", $lt: "book." } } } });
	await search(it.env, claude, { query: "what keeps warmth", kinds: ["media", "fact"] });
	expect(it.search.asked.at(-1)).toMatchObject({ retrieval: { filters: { filename: { $gte: "fact-", $lt: "media." } } } });
	await search(it.env, claude, { query: "what keeps warmth" });
	expect(it.search.asked.at(-1)).toMatchObject({ retrieval: { filters: { filename: { $gte: "book-", $lt: "media." } } } });
});

test("each kind keeps its place among the results, and a source shows the passage", async () => {
	const source = await it.source(`${"Padding without the word. ".repeat(40)}Then the sluice was opened at last.`);
	const fact = await it.fact("The sluice is of oak.");
	const book = await it.book("Water", "## Sluice\n\nThe sluice lets the water by.");
	const reply = await search(it.env, claude, { query: "sluice" });
	for (const found of [source, fact, book]) expect(reply).toContain(found);
	expect(reply).toMatch(new RegExp(`${source} .*\\n {4}.*Then the sluice was opened`));
	expect(await search(it.env, companion, { query: "sluice" }), "a reader is given no source's words").not.toContain("was opened");
});

test("a word too short for the index is looked for in what the library wrote, and in the titles of sources", async () => {
	const source = await it.source("Nothing here.");
	await it.env.DB.prepare("UPDATE sources SET title = '价格 page' WHERE id = ?").bind(source).run();
	const reply = await search(it.env, claude, { query: "价格" });
	expect(reply).toContain(source);
	expect(reply).toContain("of the sources only the titles were looked through");
});

test("an index that fails is not answered by reading everything", async () => {
	const asked: string[] = [];
	const DB = {
		prepare: (sql: string) => {
			asked.push(sql);
			return it.env.DB.prepare(sql.includes("MATCH") ? "SELECT * FROM no_such_table WHERE ? = ?" : sql);
		},
	} as unknown as D1Database;
	const reply = await search({ ...it.env, DB }, claude, { query: "sluice gate" });
	expect(reply).toContain("full-text index");
	expect(asked.filter((sql) => sql.includes("LIKE"))).toEqual([]);
});

test("an item the index by meaning has no time for is sent again", async () => {
	const { sendItem } = await import("../../src/meaning");
	let refused = 2;
	const upload = async (name: string, content: string | Blob): Promise<void> => {
		if (refused-- > 0) throw new Error("You are being rate limited.");
		await it.search.items.upload(name, content);
	};
	const busy = { search: it.search.search, items: { ...it.search.items, upload } };
	await sendItem(busy, { name: "fact-F0000.md", content: "Later." }, 1);
	expect(it.search.held.get("fact-F0000.md")).toBe("Later.");
	refused = 9;
	await expect(sendItem(busy, { name: "fact-F0001x.md", content: "Never." }, 1)).rejects.toThrow("rate limited");
	it.search.held.delete("fact-F0000.md");
});

test("what is gone from the catalogue is taken out of the index by meaning, slice by slice", async () => {
	const kept = await it.fact("The weir is whole.");
	const gone = [await it.fact("The weir is broken."), await it.fact("The weir is of clay.")];
	await it.settled();
	for (const fact of gone) await it.env.DB.prepare("UPDATE facts SET status = 'retired' WHERE id = ?").bind(fact).run();
	let after: string | null = "";
	while (after !== null) {
		const slice: Awaited<ReturnType<typeof reindex>> = await reindex(it.env, "gone", after, 1);
		expect(slice.error).toBeUndefined();
		after = slice.next;
	}
	expect([...gone, kept].map((fact) => it.search.held.has(`fact-${fact}.md`))).toEqual([false, false, true]);
});

test("sources are found by their words, and the index by meaning is neither asked for them nor left holding them", async () => {
	const source = await it.source("The lock keeper keeps a ledger.");
	const fact = await it.fact("The lock is of iron.");
	await it.settled();
	const asked = it.search.asked.length;
	expect(await search(it.env, claude, { query: "keeper ledger", kinds: ["source"] })).toContain(source);
	expect(it.search.asked.length).toBe(asked);
	await search(it.env, claude, { query: "keeper ledger", kinds: ["source", "book"] });
	expect(it.search.asked.at(-1)).toMatchObject({ retrieval: { filters: { filename: { $gte: "book-", $lt: "book." } } } });

	for (const n of [1, 2, 3, 4, 5]) it.search.held.set(`source-S000${n}.md`, "From before.");
	const { delete: remove } = it.search.items;
	it.search.items.delete = async () => {
		throw new Error("unreachable");
	};
	expect(await reindex(it.env, "source", "", 2)).toMatchObject({ indexed: 0, next: null, error: expect.stringContaining("unreachable") });
	it.search.items.delete = remove;
	let removed = 0;
	let after: string | null = "";
	while (after !== null) {
		const slice: Awaited<ReturnType<typeof reindex>> = await reindex(it.env, "source", after, 2);
		removed += slice.indexed;
		after = slice.next;
	}
	expect(removed).toBe(5);
	expect([...it.search.held.keys()].filter((key) => key.startsWith("source-"))).toEqual([]);
	expect(it.search.held.has(`fact-${fact}.md`)).toBe(true);
});
