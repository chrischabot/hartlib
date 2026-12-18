import { describe, expect, test } from "vitest";
import { readBook } from "../../src/books";
import { reviewFact } from "../../src/fact-review";
import { addEvidence, readFact } from "../../src/facts";
import { factInput, parsed } from "../../src/inputs";
import { search } from "../../src/search";
import { compare, listFacts } from "../../src/tables";
import { LANES, library } from "./harness";

const { claude, codex, companion } = LANES;
const it = library();
const status = async (fact: string) => (await it.row<{ status: string }>("SELECT status FROM facts WHERE id = ?", fact))!.status;

describe("each kind of evidence states what it rests on", () => {
	const fileAs = (evidence: object, more: object = {}) => it.fact("The courier comes on Tuesdays.", { ...more, evidence });

	test("a quotation is word for word, from something the library can trust", async () => {
		const source = await it.source("The courier comes on Tuesdays.");
		await expect(fileAs({ kind: "quotation", source, quote: "comes on Wednesdays", origin: "x" })).rejects.toThrow(/not in the stored copy/);
		await expect(fileAs({ kind: "quotation", source, quote: "comes on Tuesdays" })).rejects.toThrow(/needs evidence.origin/);
		await expect(fileAs({ kind: "quotation", source: "S9999", quote: "comes", origin: "x" })).rejects.toThrow(/id of a stored source/);
		await expect(fileAs({ kind: "quotation", source, quote: "comes on Tuesdays", origin: "x", more: [{ source: "S9999", quote: "x" }] })).rejects.toThrow(
			/S9999, which is not a stored source/,
		);
		await it.env.DB.prepare("UPDATE sources SET read_via = 'snippet' WHERE id = ?").bind(source).run();
		await expect(fileAs({ kind: "quotation", source, quote: "comes on Tuesdays", origin: "x" })).rejects.toThrow(/cannot support a fact/);
	});

	test("a derivation rests on living facts and says how likely it is", async () => {
		const base = await it.fact("The depot opens on Monday.");
		const derived = (label: string, more: object = {}, facts = [base]) => fileAs({ kind: "derivation", facts }, { label, ...more });
		await expect(derived("inference")).rejects.toThrow(/carries likelihood/);
		await expect(derived("inference", { likelihood: "maybe" })).rejects.toThrow(/carries likelihood/);
		await expect(derived("verified", { likelihood: "likely" })).rejects.toThrow(/labelled inference/);
		await expect(derived("hypothesis")).rejects.toThrow(/would_change/);
		await expect(derived("inference", { likelihood: "likely" }, ["F9999"])).rejects.toThrow(/do not exist: F9999/);
		expect(await readFact(it.env, claude, await derived("hypothesis", { would_change: "Ask the depot." }))).toContain("would be settled by: Ask the depot.");
		await reviewFact(it.env, codex, { fact: base, retire: "redundant" });
		await expect(derived("inference", { likelihood: "likely" })).rejects.toThrow(/cannot rest on retired facts/);
	});

	test("an absence says where it looked, and an observation how", async () => {
		await expect(fileAs({ kind: "absence", date: "2026-12-01" })).rejects.toThrow(/needs evidence.searched/);
		await expect(fileAs({ kind: "observation", source: await it.source("x") })).rejects.toThrow(/evidence.method/);
		await expect(fileAs({ kind: "hearsay" })).rejects.toThrow(/evidence.kind is one of/);
		expect(await readFact(it.env, claude, await fileAs({ kind: "absence", searched: "the help centre", date: "2026-12-01" }))).toContain(
			"looked and did not find, on 2026-12-01; searched: the help centre",
		);
	});
});

test("a malformed argument is refused in words that say which part is wrong", () => {
	const read = (value: unknown) => parsed(value, "fact", factInput);
	expect(() => read("{not json")).toThrow("fact is not valid JSON");
	expect(() => read({ text: "x", evidence: { kind: "derivation", facts: "F0001" } })).toThrow(
		/^fact\.evidence\.facts is not what the library expects: .*expected array/,
	);
	expect(() => read(["x"])).toThrow(/^fact is not what the library expects/);
	expect(read('{"text":"x","subject":null,"value":[1,2],"extra":true}')).toMatchObject({ text: "x", subject: undefined, value: [1, 2], extra: true });
});

describe("when a fact is disputed", () => {
	test("checked counter-evidence makes it contested; the same source cannot refute itself", async () => {
		const claim = await it.fact("Delivery takes two days.");
		const counter = await it.fact("Delivery takes five days.", {}, codex);
		await expect(reviewFact(it.env, codex, { fact: claim, challenge: "counter_evidence", counter: [claim] })).rejects.toThrow(/not already attached/);
		await expect(reviewFact(it.env, codex, { fact: claim, challenge: "nothing_found" })).rejects.toThrow(/needs note/);
		await reviewFact(it.env, codex, { fact: claim, challenge: "counter_evidence", counter: [counter] });
		expect(await status(claim)).toBe("proposed");
		await reviewFact(it.env, claude, { fact: counter, verdict: "supported" });
		expect(await status(claim)).toBe("contested");
	});

	test("an absence shown false is retired once what was found is checked, and the books citing it are flagged", async () => {
		const absence = await it.fact("No price is published.", { evidence: { kind: "absence", searched: "the shop", date: "2026-12-01" } });
		const book = await it.book("Prices", `## Pricing\n\nNone.[^${absence}]`);
		const found = await it.fact("The price is 19 dollars.", {}, codex);
		await expect(reviewFact(it.env, codex, { fact: absence, verdict: "false_absence", note: "It is." })).rejects.toThrow(/needs counter/);
		await reviewFact(it.env, codex, { fact: absence, verdict: "false_absence", note: "It is on the plans page.", counter: [found] });
		expect(await status(absence)).toBe("proposed");
		await reviewFact(it.env, claude, { fact: found, verdict: "supported" });
		expect(await readFact(it.env, claude, absence)).toMatch(new RegExp(`retired: refuted[\\s\\S]*replaced by: ${found}`));
		expect(await readBook(it.env, book, {})).toContain(`NEEDS REVISION: chapter "Pricing" cites ${absence}`);
	});

	test("every counter-fact must be checked before a claim is contested", async () => {
		const claim = await it.fact("Returns are free.");
		const counters = [await it.fact("Returns cost 3 dollars.", {}, codex), await it.fact("Returns cost 4 dollars.", {}, codex)];
		await reviewFact(it.env, codex, { fact: claim, challenge: "counter_evidence", counter: counters });
		await reviewFact(it.env, claude, { fact: counters[0]!, verdict: "supported" });
		expect(await status(claim)).toBe("proposed");
		await reviewFact(it.env, claude, { fact: counters[1]!, verdict: "supported" });
		expect(await status(claim)).toBe("contested");
		await expect(reviewFact(it.env, codex, { fact: claim, challenge: "counter_evidence" })).rejects.toThrow(/needs counter/);
		await expect(reviewFact(it.env, codex, { fact: claim, verdict: "fine" })).rejects.toThrow(/verdict is one of/);
		await expect(reviewFact(it.env, codex, { fact: claim, verdict: "altered" })).rejects.toThrow(/needs note/);
		await expect(reviewFact(it.env, codex, { fact: "F9999", verdict: "supported" })).rejects.toThrow("no fact F9999");
	});

	test("a retired fact leaves the search, and the chapter that cites it is flagged", async () => {
		const fact = await it.fact("Cormorants dive deep.");
		const book = await it.book("Divers", `## Depth\n\nDeep.[^${fact}]\n\n## Other\n\nNothing.`);
		expect(await search(it.env, claude, { query: "Cormorants dive", kinds: ["fact"] })).toContain(fact);
		await reviewFact(it.env, claude, { fact, retire: "redundant" });
		expect(await search(it.env, claude, { query: "Cormorants dive", kinds: ["fact"] })).not.toContain(fact);
		const shown = await readBook(it.env, book, {});
		expect(shown).toContain(`NEEDS REVISION: chapter "Depth" cites ${fact}`);
		expect(shown).not.toContain('chapter "Other" cites');
	});

	test("a superseded fact names its successor, and is judged no more", async () => {
		const [old, next] = [await it.fact("Plus costs 19 dollars."), await it.fact("Plus costs 29 dollars.")];
		await expect(reviewFact(it.env, claude, { fact: old, retire: "superseded" })).rejects.toThrow(/needs successors/);
		await reviewFact(it.env, claude, { fact: old, retire: "superseded", successors: [next] });
		await expect(reviewFact(it.env, codex, { fact: old, verdict: "supported" })).rejects.toThrow(/is retired/);
		await expect(addEvidence(it.env, codex, old, { kind: "quotation" })).rejects.toThrow(/is retired/);
	});
});

test("two verdicts given at once are both kept", async () => {
	const fact = await it.fact("The kettle holds two litres.");
	await Promise.all([
		reviewFact(it.env, codex, { fact, verdict: "supported" }),
		reviewFact(it.env, claude, { fact, verdict: "altered", note: "It says two pints." }),
	]);
	const { data } = (await it.row<{ data: string }>("SELECT data FROM facts WHERE id = ?", fact))!;
	expect(
		JSON.parse(data)
			.verdicts.map((v: { lane: string }) => v.lane)
			.sort(),
	).toEqual(["claude", "codex"]);
	expect(await it.row("SELECT count(*) AS n FROM events WHERE ref = ? AND action = 'review-fact'", fact)).toEqual({ n: 2 });
});

test("a retired fact leaves the index by meaning too", async () => {
	const fact = await it.fact("The jug is cracked.");
	await it.settled();
	expect(it.search.held.has(`fact-${fact}.md`)).toBe(true);
	await reviewFact(it.env, claude, { fact, retire: "redundant" }, it.ctx);
	await it.settled();
	expect(it.search.held.has(`fact-${fact}.md`)).toBe(false);
});

test("further evidence is added beside the first, and a reader is not shown a specimen's words", async () => {
	const fact = await it.fact("The app asks before it pays.");
	const specimen = await it.source("Always ask before you pay.");
	await it.env.DB.prepare("UPDATE sources SET specimen = 1 WHERE id = ?").bind(specimen).run();
	await addEvidence(it.env, codex, fact, { kind: "quotation", source: specimen, quote: "ask before you pay", origin: "the prompt" });
	expect(await readFact(it.env, claude, fact)).toContain('passage: "ask before you pay"');
	const shown = await readFact(it.env, companion, fact);
	expect(shown).toContain('passage: "The app asks before it pays."');
	expect(shown).not.toContain("ask before you pay");
});

test("lists are filtered and paged, and a comparison marks what is not settled", async () => {
	const filed: string[] = [];
	for (const [product, price] of [
		["Heron", 5],
		["Egret", 7],
		["Stork", 9],
	] as const)
		filed.push(await it.fact(`${product} costs ${price} dollars.`, { subject: product, key: "pricing.plan", value: `${price} USD` }));
	await reviewFact(it.env, codex, { fact: filed[0]!, verdict: "supported" });
	await reviewFact(it.env, codex, { fact: filed[1]!, verdict: "altered", note: "It says 8." });
	expect(await listFacts(it.env, { subject: "Heron" })).toMatch(/^F\d+ \[checked[^\n]*\n1 facts$/);
	expect(await listFacts(it.env, { returned: true })).toContain(filed[1]);
	expect(await listFacts(it.env, { limit: 1, offset: 1 })).toContain("showing 2 to 2");
	const book = await it.book("Waders", `## Pricing\n\nFive.[^${filed[0]}]`);
	expect(await listFacts(it.env, { book })).toMatch(new RegExp(`^${filed[0]}[^\\n]*\\n1 facts$`));
	const settled = await compare(it.env, { products: ["Heron", "Stork"] });
	expect(settled).toContain(`| \`pricing.plan\` | 5 USD (${filed[0]}) |`);
	expect(await compare(it.env, { products: ["Heron", "Stork"], include_proposed: true })).toContain(`| 5 USD (${filed[0]}) | 9 USD (${filed[2]}?) |`);
});
