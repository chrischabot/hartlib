import { expect, test } from "vitest";
import { reindex } from "../../src/admin";
import { reviewFact } from "../../src/facts";
import { search } from "../../src/search";
import { LANES, library } from "./harness";

const { claude, companion } = LANES;
const it = library();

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
