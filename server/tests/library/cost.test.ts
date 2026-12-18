import { beforeEach, describe, expect, test, vi } from "vitest";
import { check } from "../../src/admin";
import { readBook, reviseBook } from "../../src/books";
import type { Env } from "../../src/core";
import { reviewFact, reviewFacts } from "../../src/fact-review";
import { fileInput, fileRecord } from "../../src/filing";
import { findMedia } from "../../src/media-find";
import { latest, loadBook, search as roomSearch } from "../../src/reader/data";
import { search } from "../../src/search";
import { listFacts } from "../../src/tables";
import { history, read } from "../../src/views";
import { attachPart } from "../../src/volumes";
import { id, LANES, library } from "./harness";

// What the library asks of its database, which does one thing at a time for everybody. A slow question shows only in a
// library of thousands of records, so what is tested is how each is answered: by which index, and in how many calls.
const { claude, codex } = LANES;
const it = library();
beforeEach(() => vi.stubGlobal("caches", { default: { match: async () => undefined, put: async () => undefined } }));

/** The library with every statement written down, and every journey to the database counted. */
function watched(): { env: Env; asked: Array<{ sql: string; binds: unknown[] }>; journeys: () => number } {
	const asked: Array<{ sql: string; binds: unknown[] }> = [];
	let journeys = 0;
	const watch = (statement: D1PreparedStatement, sql: string, binds: unknown[]): D1PreparedStatement =>
		new Proxy(statement, {
			get: (target, name) => {
				if (name === "bound") return target;
				if (name === "said") return { sql, binds };
				if (name === "bind") return (...values: unknown[]) => watch(target.bind(...values), sql, values);
				const value = Reflect.get(target, name);
				if (typeof value !== "function") return value;
				return (...args: unknown[]) => {
					journeys++;
					asked.push({ sql, binds });
					return value.apply(target, args);
				};
			},
		});
	const DB = {
		prepare: (sql: string) => watch(it.env.DB.prepare(sql), sql, []),
		batch: (list: Array<D1PreparedStatement & { bound: D1PreparedStatement; said: { sql: string; binds: unknown[] } }>) => {
			journeys++;
			asked.push(...list.map((statement) => statement.said));
			return it.env.DB.batch(list.map((statement) => statement.bound));
		},
	};
	return { env: { ...it.env, DB: DB as unknown as D1Database }, asked, journeys: () => journeys };
}

/** Tables that grow without end. Reading one through, for a few rows of it, is what must not come back. */
const LARGE =
	/^SCAN (facts|f|events|book_text|t|source_text|sources|s|search_rows|r|search_idx|source_idx|i)\b(?!.*(USING (COVERING )?INDEX|VIRTUAL TABLE INDEX \d+:(=|rM)))/;

/** Nor are the facts gone through by their status, which thousands share, when few are wanted. */
const BY_STATUS = /facts_status/;

async function readThrough(work: (env: Env) => Promise<unknown>): Promise<string[]> {
	const { env, asked } = watched();
	await work(env);
	expect(asked.length).toBeGreaterThan(0);
	const found: string[] = [];
	for (const { sql, binds } of asked.filter(({ sql }) => /^\s*(SELECT|WITH)/.test(sql))) {
		const plan = await it.env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`)
			.bind(...binds)
			.all<{ detail: string }>();
		for (const { detail } of plan.results) if (LARGE.test(detail) || BY_STATUS.test(detail)) found.push(`${detail} — ${sql.slice(0, 160)}`);
	}
	return found;
}

describe("no large table is read through", () => {
	test("for a verdict, which may settle another fact", async () => {
		const fact = await it.fact("The tide turns at six.");
		expect(await readThrough((env) => reviewFact(env, codex, { fact, verdict: "supported" }))).toEqual([]);
	});

	test("for a list by the name of a piece of work, or a lane's history", async () => {
		expect(await readThrough((env) => listFacts(env, { batch: "sweep" }))).toEqual([]);
		expect(await readThrough((env) => history(env, claude, { lane: "codex" }))).toEqual([]);
	});

	test("for a word too short for the index, among media or chapters", async () => {
		await it.media("ox.png", "ox bytes", { title: "Ox" });
		await it.book("Oxen", "## Ox\n\nAn ox pulls.");
		expect(await readThrough((env) => findMedia(env, { q: "ox" }))).toEqual([]);
		expect(await readThrough((env) => roomSearch(env, "ox"))).toEqual([]);
		expect((await findMedia(it.env, { q: "ox" })).rows.map((row) => row.title)).toEqual(["Ox"]);
		expect((await roomSearch(it.env, "ox")).map((hit) => hit.chapter)).toContain("Ox");
	});

	test("for a search by words, or for what a book was before", async () => {
		const book = await it.book("Herons", "## Diet\n\nHerons eat fish.");
		expect(await readThrough((env) => search(env, claude, { query: "herons fish" }))).toEqual([]);
		expect(await readThrough((env) => history(env, claude, { ref: book }))).toEqual([]);
		expect(await readThrough((env) => latest(env, "a@b"))).not.toContainEqual(expect.stringContaining("events"));
	});
});

describe("journeys to the database do not grow with", () => {
	test("the parts of a book", async () => {
		const whole = await it.book("Birds", "");
		for (const name of ["Waders", "Divers", "Gulls", "Terns"]) {
			const part = await it.book(name, `## Range\n\n${name} range widely.`);
			await attachPart(it.env, claude, { book: whole, part });
		}
		const room = watched();
		const book = await loadBook(room.env, whole, undefined, "gulls--range");
		expect(room.journeys()).toBeLessThanOrEqual(2);
		expect(book!.chapters.filter((chapter) => chapter.html).map((chapter) => chapter.key)).toEqual(["gulls--range"]);
		expect(book!.chapters).toHaveLength(9);
		const agent = watched();
		expect(await readBook(agent.env, whole, {})).toContain("Terns / Range (");
		expect(agent.journeys()).toBeLessThanOrEqual(6);
	});

	test("the facts that quote one page", async () => {
		const source = await it.source("One. Two is here. Three is here. Four is here. Five is here.");
		const facts = ["Two is here", "Three is here", "Four is here", "Five is here"].map((quote) => ({
			text: quote,
			label: "source_claim",
			attribution: "the page",
			evidence: { kind: "quotation", source, quote, origin: "the page" },
		}));
		const desk = watched();
		const reply = await fileRecord(desk.env, claude, it.ctx, fileInput.parse({ what: "facts", facts }));
		expect(reply).toContain("4 of 4 filed");
		expect(desk.asked.filter(({ sql }) => sql.includes("FROM source_text"))).toHaveLength(1);
		const filed = reply.match(/^F\d+/gm)!;
		const review = watched();
		const said = await reviewFacts(
			review.env,
			codex,
			filed.map((fact) => ({ fact, verdict: "supported" })),
		);
		expect(said.split("\n")).toHaveLength(4);
		expect(review.journeys(), "one for all the facts, and one for each verdict").toBeLessThanOrEqual(filed.length + 1);
	});
});

test("a further page of a chapter's evidence does not send the chapter again", async () => {
	const facts: string[] = [];
	for (let i = 0; i < 10; i++) facts.push(await it.fact(`Observation number ${i} of the marsh.`));
	const book = await it.book("Marsh", `## Seen\n\n${facts.map((fact, i) => `Sentence ${i}.[^${fact}]`).join(" ")}`);
	const packet = { id: book, chapter: "Seen", evidence: true };
	const first = await read(it.env, claude, packet);
	expect(first).toContain("Sentence 9.");
	expect(first).toContain("offset:8");
	const second = await read(it.env, claude, { ...packet, offset: 8 });
	expect(second).toMatch(new RegExp(`^${book} {2}Marsh, edition 1, chapter "Seen": .*\\(9 to 10 of 10\\)`));
	expect(second).toContain(facts[9]);
	expect(second).not.toContain("Sentence");
	await expect(read(it.env, claude, { ...packet, offset: 10 })).rejects.toThrow(/cites 10 facts; offset 10 is past its end/);
});

test("the owner's check reads a stored copy again only when what rests on it has changed", async () => {
	await it.fact("The gate shuts at nine.");
	const all = async (full = false) => {
		const page = await check(it.env, "", 500, full);
		expect(page.problems).toEqual([]);
		return page.read;
	};
	expect(await all()).toBeGreaterThan(0);
	expect(await all()).toBe(0);
	await it.fact("The gate opens at seven.");
	expect(await all()).toBe(1);
	expect(await all(true)).toBeGreaterThan(1);
	const broken = await it.fact("The gate is green.");
	await it.env.DB.prepare("UPDATE facts SET evidence = json_set(evidence, '$.quote', 'is blue') WHERE id = ?").bind(broken).run();
	for (const _ of [1, 2]) expect((await check(it.env, "", 500)).problems, "a fault is told every time").toEqual([expect.stringContaining(broken)]);
	await it.env.DB.prepare("DELETE FROM facts WHERE id = ?").bind(broken).run();
});

describe("an earlier edition", () => {
	test("is put away in pieces, each kept once, and reads to the letter as it was", async () => {
		const book = await it.book("Tides", "## Spring\n\nHigh.\n\n## Neap\n\nLow.\n");
		const whole = (await it.row<{ text: string }>("SELECT text FROM book_text WHERE book_id = ?", book))!.text;
		const revise = (edition: number, text: string) =>
			reviseBook(it.env, claude, { book, chapter: "Neap", text, base_edition: edition, note: "Measured." }, it.ctx);
		await revise(1, "Lower.");
		await revise(2, "Lowest.");
		const { bookText } = await import("../../src/editions");
		expect(await bookText(it.env, book, 1)).toBe(whole);
		expect(await bookText(it.env, book, 2)).toContain("Lower.");
		expect(await it.row("SELECT count(*) AS n FROM book_text WHERE book_id = ? AND text != ''", book)).toEqual({ n: 1 });
		const kept = await it.env.DB.prepare("SELECT text FROM book_pieces WHERE book_id = ?").bind(book).all<{ text: string }>();
		expect(kept.results.filter((piece) => piece.text.startsWith("## Spring"))).toHaveLength(1);
		expect(await history(it.env, claude, { ref: book })).toContain(`edition 1: 2026-12-01 claude, filed (${whole.length} characters)`);
		// The list of what is new shows a book's opening, which is in its first edition.
		expect((await latest(it.env, "a@b")).find((item) => item.book === book && !item.chapter)?.note).toBe("Tides.");
	});

	test("that an import brought whole is put away later, and one that cannot be put together is told of", async () => {
		const book = await it.book("Imported", "## One\n\n1.");
		await it.env.DB.batch([
			it.env.DB.prepare("UPDATE books SET edition = 2 WHERE id = ?").bind(book),
			it.env.DB.prepare("INSERT INTO book_text (book_id, edition, text, lane, date) VALUES (?, 2, '## Abstract\n\nNew.', 'claude', '2026-12-01')").bind(book),
		]);
		const before = await readBook(it.env, book, { edition: 1 });
		const { putAwayWhole } = await import("../../src/editions");
		expect(await putAwayWhole(it.env, 20)).toBeGreaterThan(0);
		expect(await putAwayWhole(it.env, 20)).toBe(0);
		expect(await readBook(it.env, book, { edition: 1 })).toBe(before);
		await it.env.DB.prepare("DELETE FROM book_pieces WHERE book_id = ? AND text LIKE '## One%'").bind(book).run();
		expect((await check(it.env, "", 1)).problems).toContain(`${book} edition 1 has lost a chapter`);
		await it.env.DB.batch([
			it.env.DB.prepare("DELETE FROM book_text WHERE book_id = ?").bind(book),
			it.env.DB.prepare("DELETE FROM books WHERE id = ?").bind(book),
		]);
	});
});

test("a chapter taken out of a book is found no more", async () => {
	const book = await it.book("Lighthouses", "## Lamps\n\nParaffin lamps burned.");
	const named = async () => (await search(it.env, claude, { query: "paraffin lamps", kinds: ["book"] })).includes('chapter "Lamps"');
	expect(await named()).toBe(true);
	const held = () => [...it.search.held.keys()].filter((key) => key.includes(book));
	expect(held()).toHaveLength(2);
	await reviseBook(it.env, claude, { book, chapter: "Lamps", text: "", remove: true, base_edition: 1 }, it.ctx);
	await it.settled();
	expect(await named()).toBe(false);
	expect(held()).toHaveLength(1);
	expect(id(await readBook(it.env, book, {}))).toBe(book);
});

test("a book or a revision is not kept when search could not be told of it, and what search lacks is told of and put back", async () => {
	const book = await it.book("Kilns", "## Draught\n\nThe flue draws.");
	const DB = {
		prepare: (sql: string) => it.env.DB.prepare(sql.startsWith("INSERT INTO search_idx") ? sql.replace("search_idx", "no_such_index") : sql),
		batch: (list: D1PreparedStatement[]) => it.env.DB.batch(list),
	} as unknown as D1Database;
	const failing = { ...it.env, DB };
	await expect(reviseBook(failing, claude, { book, chapter: "Draught", text: "It pulls.", base_edition: 1 })).rejects.toThrow(/no_such_index/);
	expect(await it.row("SELECT edition FROM books WHERE id = ?", book)).toEqual({ edition: 1 });
	expect(await check(it.env, "", 1).then((page) => page.problems.filter((problem) => problem.includes(book)))).toEqual([]);

	const { unindexing } = await import("../../src/core");
	const fact = await it.fact("The kiln is fired twice.");
	await it.env.DB.batch([...unindexing(it.env, [book], "Draught"), ...unindexing(it.env, [fact])]);
	const told = async () => (await check(it.env, "", 1)).problems.filter((problem) => problem.includes("full-text index"));
	expect((await told()).sort()).toEqual([`${book}, chapter "Draught", is not in the full-text index`, `${fact} is not in the full-text index`]);
	const { reindex } = await import("../../src/admin");
	await reindex(it.env, "book", "", 100);
	await reindex(it.env, "fact", "", 500);
	expect(await told()).toEqual([]);
	expect(await search(it.env, claude, { query: "flue draws", kinds: ["book"] })).toContain('chapter "Draught"');
});
