import { describe, expect, test } from "vitest";
import { reviewBook } from "../../src/book-review";
import { readBook, reviseBook } from "../../src/books";
import { fileNote, inquire } from "../../src/desk";
import { search } from "../../src/search";
import { capture } from "../../src/sources";
import { attachPart, foldBook } from "../../src/volumes";
import { withdraw } from "../../src/withdraw";
import { id, LANES, library } from "./harness";

const { claude, codex, owner, companion } = LANES;
const it = library();
const titles = (reply: string): string[] => [...reply.matchAll(/^(B\d+) {2}book/gm)].map((m) => m[1]!);

describe("folding a correction into the book it corrects", () => {
	test("takes it off every list, and unfolding puts it back", async () => {
		const whole = await it.book("Pelican prices", "## Pricing\n\nPelican prices rose.");
		const old = await it.book("Pelican amendment", "## Pricing\n\nPelican prices fell.");
		await expect(foldBook(it.env, codex, { book: whole, fold: old })).rejects.toThrow(/needs note/);
		await foldBook(it.env, codex, { book: whole, fold: old, note: "Pricing carries it, edition 1." });
		expect(titles(await search(it.env, claude, { query: "Pelican prices" }))).toEqual([whole]);
		expect(it.search.held.has(`book-${old}.md`)).toBe(false);
		expect(await readBook(it.env, old, {})).toContain(`FOLDED INTO ${whole}`);
		expect(await readBook(it.env, whole, {})).toContain(`folded in: ${old} at edition 1`);
		await expect(reviseBook(it.env, claude, { book: old, chapter: "Pricing", text: "New.", base_edition: 1 })).rejects.toThrow(/was folded into/);

		await foldBook(it.env, codex, { book: whole, fold: old, unfold: true });
		expect(titles(await search(it.env, claude, { query: "Pelican prices" })).sort()).toEqual([whole, old].sort());
		expect(await readBook(it.env, whole, {})).not.toContain("folded in");
	});

	test("refuses a fold that would lose a book", async () => {
		const [a, b, c] = [await it.book("Fold A", ""), await it.book("Fold B", ""), await it.book("Fold C", "")];
		await foldBook(it.env, claude, { book: a, fold: b, note: "In A." });
		await expect(foldBook(it.env, claude, { book: a, fold: a, note: "x" })).rejects.toThrow(/into itself/);
		await expect(foldBook(it.env, claude, { book: b, fold: c, note: "x" })).rejects.toThrow(/was itself folded/);
		await expect(foldBook(it.env, claude, { book: c, fold: b, note: "x" })).rejects.toThrow(/already folded/);
		await expect(foldBook(it.env, claude, { book: c, fold: b, unfold: true })).rejects.toThrow(/is not folded into/);
		await expect(foldBook(it.env, companion, { book: c, fold: a, note: "x" })).rejects.toThrow(/reader's key cannot/);
	});
});

test("a correction filed under the old rules stops being listed on the book once it is folded", async () => {
	const [whole, old, older] = [await it.book("Corrected", ""), await it.book("Amendment", ""), await it.book("Amendment to the amendment", "")];
	const set = (book: string, data: object) => it.env.DB.prepare("UPDATE books SET data = ? WHERE id = ?").bind(JSON.stringify(data), book).run();
	await set(whole, { corrected_by: [old, "B9999"] });
	await set(old, { corrects: whole });
	await set(older, { corrects: old });
	await expect(foldBook(it.env, claude, { book: whole, fold: old, note: "x" })).rejects.toThrow(`is itself corrected by ${older}`);
	await foldBook(it.env, claude, { book: old, fold: older, note: "x" });
	await foldBook(it.env, claude, { book: whole, fold: old, note: "x" });
	expect(await readBook(it.env, whole, {})).toContain("not yet folded in: B9999");
});

test("a book in parts is read through the whole, and a detached part stands alone", async () => {
	const whole = await it.book("The whole", "");
	const second = await it.book("Second", "## Costs\n\nSecond costs.");
	const first = await it.book("First", "## Costs\n\nFirst costs.");
	await attachPart(it.env, claude, { book: whole, part: second, position: 2 });
	await attachPart(it.env, claude, { book: whole, part: first, position: 1 });
	const contents = await readBook(it.env, whole, {});
	expect(contents.indexOf("First / Costs")).toBeGreaterThan(0);
	expect(contents.indexOf("First / Costs")).toBeLessThan(contents.indexOf("Second / Costs"));
	expect(await readBook(it.env, whole, { chapter: "Second / Costs" })).toContain("Second costs.");
	await expect(attachPart(it.env, claude, { book: first, part: second })).rejects.toThrow(/cannot hold parts/);

	await attachPart(it.env, claude, { book: whole, part: second, detach: true });
	expect(await readBook(it.env, whole, {})).not.toContain("Second");
	await expect(attachPart(it.env, claude, { book: whole, part: second, detach: true })).rejects.toThrow(/is not a part/);
});

test("two revisions of one edition: one is kept, and the other is told to read again", async () => {
	const book = await it.book("Contended", "## Pricing\n\nOld.");
	const revise = (text: string) => reviseBook(it.env, claude, { book, chapter: "Pricing", text, base_edition: 1 });
	const outcomes = await Promise.allSettled([revise("From one."), revise("From another.")]);
	expect(outcomes.map((o) => o.status).sort()).toEqual(["fulfilled", "rejected"]);
	expect(String(outcomes.find((o) => o.status === "rejected")?.reason)).toMatch(/changed during revision|is at edition 2/);
	expect(await it.row("SELECT edition, (SELECT count(*) FROM book_text WHERE book_id = books.id) AS kept FROM books WHERE id = ?", book)).toEqual({
		edition: 2,
		kept: 2,
	});
});

test("a chapter is moved and removed, and the abstract always stays", async () => {
	const book = await it.book("Ordered", "## One\n\n1.\n\n## Two\n\n2.");
	await reviseBook(it.env, claude, { book, chapter: "Two", text: "", after: "Abstract", base_edition: 1 });
	const moved = await readBook(it.env, book, {});
	expect(moved.indexOf("## Two")).toBeLessThan(moved.indexOf("## One"));
	await reviseBook(it.env, claude, { book, chapter: "One", text: "", remove: true, base_edition: 2 });
	expect(await readBook(it.env, book, {})).not.toContain("## One");
	expect(await readBook(it.env, book, { edition: 2 })).toContain("## One");
	await expect(reviseBook(it.env, claude, { book, chapter: "Abstract", text: "", remove: true, base_edition: 3 })).rejects.toThrow(/keeps its abstract/);
});

test("a book is closed by its author after two reviews, and there is no third", async () => {
	const book = await it.book("Judged", "");
	const review = (result: string) => reviewBook(it.env, codex, { book, result, note: "Read in full." });
	await review("revise");
	await expect(reviewBook(it.env, claude, { book, close: true, note: "Done." })).rejects.toThrow(/second independent review/);
	await review("pass");
	await expect(review("pass")).rejects.toThrow(/There is no third/);
	await reviewBook(it.env, claude, { book, close: true, note: "Corrected the price." });
	expect(await readBook(it.env, book, {})).toContain("author's closing note at edition 1 (claude, 2026-12-01): Corrected the price.");
});

describe("withdrawing work that should never have been filed", () => {
	async function strayWork(name: string) {
		const inquiry = id(await inquire(it.env, claude, { statement: { objective: `Debugging ${name}`, decision: "None." } }));
		const stray = await it.fact(`The ${name} wrote this by mistake.`);
		const shared = await it.fact(`The ${name} found something true.`);
		const book = await it.book(`${name} session`, `## Found\n\nStray.[^${stray}] Shared.[^${shared}]`, inquiry);
		const keeper = await it.book(`${name} study`, `## Found\n\nShared.[^${shared}]`);
		const source = async (fact: string) =>
			JSON.parse((await it.row<{ evidence: string }>("SELECT evidence FROM facts WHERE id = ?", fact))!.evidence).source as string;
		return { inquiry, stray, shared, book, keeper, straySource: await source(stray), sharedSource: await source(shared) };
	}
	const present = async (table: string, ref: string) => (await it.row<{ n: number }>(`SELECT count(*) AS n FROM ${table} WHERE id = ?`, ref))!.n === 1;

	test("removes the inquiry with what only it used, and keeps what another book rests on", async () => {
		const work = await strayWork("linter");
		const preview = await withdraw(it.env, owner, { id: work.inquiry, why: "a debugging session", dry_run: true });
		expect(preview).toContain(`would withdraw inquiry ${work.inquiry}, books ${work.book}, notes none, facts ${work.stray}, sources ${work.straySource}`);
		expect(await present("books", work.book)).toBe(true);

		await withdraw(it.env, owner, { id: work.inquiry, why: "a debugging session" });
		for (const [table, ref] of [
			["inquiries", work.inquiry],
			["books", work.book],
			["facts", work.stray],
			["sources", work.straySource],
		] as const)
			expect(await present(table, ref), ref).toBe(false);
		for (const [table, ref] of [
			["books", work.keeper],
			["facts", work.shared],
			["sources", work.sharedSource],
		] as const)
			expect(await present(table, ref), ref).toBe(true);
		expect(await search(it.env, claude, { query: "linter mistake" })).not.toContain(work.stray);
		expect(it.search.held.has(`fact-${work.stray}.md`)).toBe(false);
		expect(await it.row("SELECT lane, json_extract(detail, '$.why') AS why FROM events WHERE action = 'withdraw' AND ref = ?", work.inquiry)).toEqual({
			lane: "owner",
			why: "a debugging session",
		});
	});

	test("takes the notes, the search entries and the stored bytes with it", async () => {
		const inquiry = id(await inquire(it.env, claude, { statement: { objective: "Stray", decision: "None." } }));
		it.web.set("https://stray.test/", { body: "Stray bytes on a stray page. ".repeat(10) });
		const source = id(await capture(it.env, claude, { url: "https://stray.test/", title: "Stray", why: "x", rating: 1 }, it.ctx));
		const fact = await it.fact("A stray page.", { evidence: { kind: "quotation", source, quote: "a stray page", origin: "x" } });
		const book = await it.book("Stray volume", `## Found\n\nIt.[^${fact}]`, inquiry);
		const note = id((await fileNote(it.env, claude, { on: book, text: "A note on it." })).replace(book, ""));
		const other = id((await fileNote(it.env, claude, { text: "A note on nothing." })).trim());
		expect(await withdraw(it.env, owner, { id: ` ${inquiry.toLowerCase()} `, why: "x" })).toBe(
			`withdrew inquiry ${inquiry}, books ${book}, notes ${note}, facts ${fact}, sources ${source}`,
		);
		expect([await present("notes", note), await present("notes", other)]).toEqual([false, true]);
		expect(await it.env.BLOBS.head(`sources/${source}.raw`)).toBeNull();
		expect(await it.row("SELECT count(*) AS n FROM search_idx WHERE ref IN (?, ?, ?)", book, fact, source)).toEqual({ n: 0 });
		expect([...it.search.held.keys()].filter((name) => [book, fact, source].some((ref) => name.includes(ref)))).toEqual([]);
	});

	test("is for stray work: more than ten books are refused", async () => {
		const inquiry = id(await inquire(it.env, claude, { statement: { objective: "Large", decision: "None." } }));
		for (let i = 0; i < 11; i++) await it.book(`Large ${i}`, "", inquiry);
		await expect(withdraw(it.env, owner, { id: inquiry, why: "x" })).rejects.toThrow(/holds 11 books/);
		await expect(withdraw(it.env, owner, { id: "I9999", why: "x" })).rejects.toThrow(/no inquiry I9999/);
		await expect(withdraw(it.env, owner, { id: "B9999", why: "x" })).rejects.toThrow(/no book B9999/);
	});

	test("keeps a fact that another fact is derived from", async () => {
		const work = await strayWork("profiler");
		await it.fact("So it happens often.", { label: "inference", likelihood: "likely", evidence: { kind: "derivation", facts: [work.stray] } });
		await withdraw(it.env, owner, { id: work.book, why: "a test" });
		expect(await present("facts", work.stray)).toBe(true);
		expect(await present("inquiries", work.inquiry)).toBe(true);
	});

	test("is the owner's alone, needs a reason, and leaves parts to be dealt with first", async () => {
		const whole = await it.book("Holds parts", "");
		const part = await it.book("A part", "");
		await attachPart(it.env, claude, { book: whole, part });
		await expect(withdraw(it.env, claude, { id: whole, why: "x" })).rejects.toThrow(/researcher's key cannot/);
		await expect(withdraw(it.env, owner, { id: whole })).rejects.toThrow(/needs why/);
		await expect(withdraw(it.env, owner, { id: whole, why: "x" })).rejects.toThrow(`${part} are parts of what you would withdraw`);
		await expect(withdraw(it.env, owner, { id: "F0001", why: "x" })).rejects.toThrow(/takes an inquiry/);
	});
});
