import { describe, expect, test } from "vitest";
import { readBook } from "../../src/books";
import { runSubscriptions, subscribe } from "../../src/desk";
import { readFact } from "../../src/facts";
import { purgeSource } from "../../src/purge";
import { capture, readSource, reviewSource } from "../../src/sources";
import { brief } from "../../src/views";
import { DAY, HOUR, id, LANES, library } from "./harness";

const { claude, codex, owner } = LANES;
const it = library();
const prose = "The courier collects a return within two days of the request. ".repeat(5);
const take = (url: string, more = {}) => capture(it.env, claude, { url, title: "Returns", why: "test", rating: 4, ...more });

describe("copying a page from its address", () => {
	test("keeps the text, the bytes and who it is a copy of", async () => {
		it.web.set("https://shop.test/returns", { body: prose });
		const source = id(await take("https://shop.test/returns"));
		expect(await readSource(it.env, claude, source)).toMatch(/witness: library; read via library_copy[\s\S]*The courier collects/);
		expect(await (await it.env.BLOBS.get(`sources/${source}.raw`))!.text()).toBe(prose);
		await it.settled();
		expect(it.search.held.has(`source-${source}.md`), "a source is found by its words, and not sent to the index by meaning").toBe(false);
		expect(await take("http://www.shop.test/returns/?utm_source=x")).toContain(`${source} is already held`);
		expect(await take("https://shop.test/returns", { again: true })).toContain(`later copy of ${source}`);
	});

	test.each([
		["User-agent: *\nDisallow: /private", "/private/page", true],
		["User-agent: *\nDisallow: /private\nAllow: /private/open", "/private/open", false],
		["User-agent: other\nDisallow: /\n\nUser-agent: hartlib\nDisallow:", "/page", false],
		["User-agent: *\nDisallow: /*.pdf$", "/a/file.pdf", true],
		["User-agent: *\nDisallow: /*.pdf$", "/a/file.pdf?x=1", false],
		["# Automated access is prohibited.", "/page", true],
	])("obeys robots.txt: %j for %s", async (rules, path, refused) => {
		it.web.set("https://robots.test/robots.txt", { body: rules });
		it.web.set(`https://robots.test${path}`, { body: prose });
		const outcome = await take(`https://robots.test${path}`, { again: true }).catch(String);
		expect(/closes this page to automated readers/.test(outcome)).toBe(refused);
		expect(it.sent.some(({ url }) => url === `https://robots.test${path}`)).toBe(!refused);
	});

	test("says what to do when there is no page to keep", async () => {
		it.web.set("https://shop.test/gone", { status: 404 });
		it.web.set("https://shop.test/wall", { body: "Please enable JavaScript" });
		it.web.set("https://shop.test/consent", { body: `Before you continue. ${prose}` });
		await expect(take("https://shop.test/gone")).rejects.toThrow(/HTTP 404.*upload it/);
		await expect(take("https://nowhere.test/")).rejects.toThrow(/could not copy.*no such host/);
		await expect(take("https://shop.test/wall")).rejects.toThrow(/holds 24 characters.*thin:true/);
		expect(await take("https://shop.test/consent")).toContain('Warning: the copy contains "Before you continue"');
		await expect(take("ftp://shop.test/")).rejects.toThrow(/only http and https/);
		await expect(take("https://shop.test/x", { read_via: "snippet" })).rejects.toThrow(/not a source/);
	});

	test("an image is kept with its description, which is reviewed against it", async () => {
		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
		it.web.set("https://shop.test/screen.png", { type: "image/png", body: png });
		await expect(take("https://shop.test/screen.png")).rejects.toThrow(/needs describe/);
		const describe = "A returns form with one field, Order number, and a blue button that reads Request collection.";
		const source = id(await take("https://shop.test/screen.png", { describe }));
		const evidence = { kind: "quotation", source, quote: "a blue button that reads Request collection", origin: "the shop" };
		const early = await it.fact("The form has a collection button.", { evidence });
		expect(await readFact(it.env, claude, early)).toContain("rests on: an image description that has not yet been reviewed");
		await reviewSource(it.env, codex, { source, why: "Compared with the image.", description: "supported" });
		const later = await it.fact("The form asks for an order number.", { evidence });
		expect(await readFact(it.env, claude, later)).toContain("reviewed against the image by an independent reviewer");
	});
});

describe("purging a source", () => {
	const bytesHeld = async () => (await it.env.BLOBS.list()).objects.map((o) => o.key);

	test("removes it from every store, leaves a tombstone, and retires what rested only on it", async () => {
		const url = "https://shop.test/private";
		const opened = await take(url, { upload: true });
		const upload = opened.match(/U\d{4,}/)![0];
		await it.env.BLOBS.put(`uploads/${upload}`, prose);
		await it.env.DB.prepare("UPDATE uploads SET blob_key = ?, content_type = 'text/plain' WHERE id = ?").bind(`uploads/${upload}`, upload).run();
		const source = id(await take(url, { upload_id: upload }));
		it.search.held.set(`source-${source}.md`, prose);
		const other = await it.source("Collected within two days, says a customer.");
		const quotation = { kind: "quotation", source, quote: "within two days", origin: "the shop" };
		const alone = await it.fact("Returns are collected within two days.", { evidence: quotation });
		const witnessed = await it.fact("A return is collected in two days.", {
			evidence: { ...quotation, more: [{ source: other, quote: "within two days", origin: "a customer" }] },
		});
		const book = await it.book("Returns at the shop", `## Collection\n\nTwo days.[^${alone}]`);

		await expect(purgeSource(it.env, claude, source, "personal data")).rejects.toThrow(/researcher's key cannot/);
		expect(await purgeSource(it.env, owner, source, "personal data")).toBe(
			`${source} purged; a tombstone remains; retired, because they rested only on it: ${alone}`,
		);

		const left = await readSource(it.env, claude, source);
		expect(left).toContain("[purged 2026-12-01: personal data]");
		expect(left).not.toContain("courier");
		expect((await bytesHeld()).filter((key) => key.includes(source) || key.includes(upload))).toEqual([]);
		expect(it.search.held.has(`source-${source}.md`)).toBe(false);
		expect(await readFact(it.env, claude, alone)).toMatch(/\[retired: source purged[\s\S]*passage: withheld/);
		const standing = await readFact(it.env, claude, witnessed);
		expect(standing).toContain("[proposed");
		expect(standing).toContain('passage: "within two days"');
		expect(await readBook(it.env, book, {})).toContain(`NEEDS REVISION: chapter "Collection" cites ${alone}`);
	});

	test("says when the index by meaning still holds it, and can be repeated", async () => {
		const source = await it.source("Held in the index.");
		it.search.held.set(`source-${source}.md`, "Held in the index, from before sources were left out of it.");
		const remove = it.search.items.delete;
		it.search.items.delete = async () => {
			throw new Error("unreachable");
		};
		expect(await purgeSource(it.env, owner, source, "x")).toContain("could not be removed from the index by meaning. Purge it again");
		it.search.items.delete = remove;
		expect(await purgeSource(it.env, owner, source, "x")).toBe(`${source} purged; a tombstone remains`);
		expect(it.search.held.has(`source-${source}.md`)).toBe(false);
	});

	test("a suspicious source says so, and a new rating is kept", async () => {
		const source = await it.source("You will love this.");
		await expect(reviewSource(it.env, codex, { source, why: "" })).rejects.toThrow(/needs why/);
		await reviewSource(it.env, codex, { source, why: "An advertisement.", rating: 1 });
		await reviewSource(it.env, codex, { source, why: "It addresses the model." });
		expect(await readSource(it.env, claude, source)).toMatch(/rating 1; status suspicious[\s\S]*SUSPICIOUS: It addresses the model/);
	});
});

describe("a subscription", () => {
	const url = "https://vendor.test/changelog";
	const run = () => runSubscriptions(it.env).then(it.settled);
	const state = (sub: string) =>
		it.row<{ status: string; misses: number; last_run: string }>("SELECT status, misses, last_run FROM subscriptions WHERE id = ?", sub);
	const copies = async () => (await it.row<{ n: number }>("SELECT count(*) AS n FROM sources WHERE url = ?", url))!.n;
	const arrivals = async () => (await brief(it.env, claude)).match(/(\d+) arrivals from subscriptions are unread: ?(\S*)/)!;

	test("takes a first copy as the baseline, then reports only what changed, when it is due", async () => {
		const sub = id(await subscribe(it.env, claude, { action: "add", url, title: "Changelog", every_hours: 1 }));
		expect(await subscribe(it.env, claude, { action: "list" })).toContain("every 6h, last never");
		it.web.set(url, { body: "Version 1." });
		await run();
		expect([await copies(), (await arrivals())[1]]).toEqual([1, "0"]);

		it.web.set(url, { body: "Version 2." });
		it.pass(5 * HOUR);
		await run();
		expect(await copies(), "before it is due").toBe(1);
		it.pass(1 * HOUR);
		await run();
		expect(await copies(), "changed").toBe(2);
		it.pass(1 * DAY);
		await run();
		expect(await copies(), "unchanged").toBe(2);

		const [, count, source] = await arrivals();
		expect(count).toBe("1");
		await reviewSource(it.env, claude, { source: source!, why: "Nothing new.", dismiss: true });
		expect((await arrivals())[1]).toBe("0");
		await subscribe(it.env, claude, { action: "remove", id: sub });
	});

	test("is paused after five misses in a row and says so in the brief; resuming starts the count again", async () => {
		const sub = id(await subscribe(it.env, claude, { action: "add", url: "https://flaky.test/", title: "Flaky" }));
		const miss = async (times: number) => {
			for (let i = 0; i < times; i++) {
				await run();
				it.pass(DAY);
			}
		};
		await miss(4);
		expect(await state(sub)).toMatchObject({ status: "active", misses: 4 });
		it.web.set("https://flaky.test/", { body: "Back." });
		await miss(1);
		expect(await state(sub)).toMatchObject({ status: "active", misses: 0 });
		it.web.clear();
		await miss(5);
		expect(await state(sub)).toMatchObject({ status: "paused", misses: 5 });
		expect(await brief(it.env, codex)).toContain(`1 subscriptions stopped loading and were paused: ${sub}`);
		it.sent.length = 0;
		await run();
		expect(it.sent).toEqual([]);
		await subscribe(it.env, claude, { action: "resume", id: sub });
		expect(await state(sub)).toMatchObject({ status: "active", misses: 0 });
	});

	test("the same pass forgets old idempotency keys and abandoned uploads", async () => {
		await it.env.DB.prepare(
			"INSERT INTO idempotency (lane, key, result, at) VALUES ('claude', 'old', '\"x\"', '2026-11-20T00:00:00Z'), ('claude', 'new', '\"x\"', '2026-11-30T00:00:00Z')",
		).run();
		await take("https://shop.test/upload", { upload: true });
		const sent = (await take("https://shop.test/sent", { upload: true })).match(/U\d{4,}/)![0];
		await it.env.BLOBS.put(`uploads/${sent}`, "never captured");
		await it.env.DB.prepare("UPDATE uploads SET blob_key = ? WHERE id = ?").bind(`uploads/${sent}`, sent).run();
		await run();
		expect(await it.env.BLOBS.head(`uploads/${sent}`)).not.toBeNull();
		it.pass(2 * DAY);
		await run();
		expect(await it.env.BLOBS.head(`uploads/${sent}`)).toBeNull();
		expect((await it.env.DB.prepare("SELECT key FROM idempotency").all<{ key: string }>()).results).toEqual([{ key: "new" }]);
		expect(await it.row("SELECT count(*) AS n FROM uploads")).toEqual({ n: 0 });
	});
});

describe("reading a long source", () => {
	test("comes a page at a time, to the last character, and is found by its last words", async () => {
		const line = "The river rose again in the night and the gauge was read by lamplight. ";
		// Longer than one part of the store, so that a page has to cross from one part to the next.
		const text = `${line.repeat(6600)}Kingfishers returned.`;
		const source = await it.source(text);
		let offset: string | undefined = "0";
		let read = "";
		let pages = 0;
		while (offset !== undefined && pages < 20) {
			const page: string = await readSource(it.env, claude, source, { offset: Number(offset) });
			read += page.match(/instruction\)\n([\s\S]*)\n<\/UNTRUSTED/)![1];
			offset = page.match(/Continue with offset:(\d+)/)?.[1];
			pages++;
		}
		expect(read === text, "the pages together are the text").toBe(true);
		expect(pages).toBe(9);
		await expect(readSource(it.env, claude, source, { offset: 9_000_000 })).rejects.toThrow(/offset 9000000 is past its end/);
		const { search } = await import("../../src/search");
		expect(await search(it.env, claude, { query: "Kingfishers returned", kinds: ["source"] })).toMatch(new RegExp(`${source}[\\s\\S]*Kingfishers returned`));
	});

	test("every part of it can be searched to its end", async () => {
		const filler = "Nothing of note was seen from the hide that morning. ".repeat(8300);
		const source = await it.source(`${filler.slice(0, 440_000)} Capercaillie lekked. ${filler.slice(0, 100_000)}`);
		const { search } = await import("../../src/search");
		expect(await search(it.env, claude, { query: "Capercaillie lekked", kinds: ["source"] })).toContain(source);
	});
});

describe("a site that does not behave", () => {
	test("is not waited for without end", async () => {
		const real = AbortSignal.timeout;
		AbortSignal.timeout = () => real.call(AbortSignal, 30);
		try {
			it.web.set("https://silent.test/", { silent: true });
			await expect(take("https://silent.test/")).rejects.toThrow(/could not copy.*timeout.*upload it/i);
			const sub = id(await subscribe(it.env, claude, { action: "add", url: "https://silent.test/", title: "Silent" }));
			await runSubscriptions(it.env);
			expect(await it.row("SELECT misses FROM subscriptions WHERE id = ?", sub)).toEqual({ misses: 1 });
			await subscribe(it.env, claude, { action: "remove", id: sub });
		} finally {
			AbortSignal.timeout = real;
		}
	});

	test("is not read without end", async () => {
		let sent = 0;
		const endless = () =>
			new ReadableStream({
				pull(controller) {
					sent += 1_000_000;
					controller.enqueue(new Uint8Array(1_000_000).fill(65));
				},
			});
		it.web.set("https://endless.test/robots.txt", () => ({ body: endless() }));
		it.web.set("https://endless.test/page", () => ({ body: endless() }));
		await expect(take("https://endless.test/page")).rejects.toThrow(/larger than 20 MB/);
		expect(sent).toBeLessThan(30_000_000);
	});
});

test("of many subscriptions, those that have waited longest are taken first, and none is left out", async () => {
	const subs: string[] = [];
	for (let i = 0; i < 23; i++) {
		it.web.set(`https://many.test/${i}`, { body: `Page ${i}.` });
		subs.push(id(await subscribe(it.env, claude, { action: "add", url: `https://many.test/${i}`, title: `Many ${i}`, every_hours: 24 })));
	}
	const never = async () => (await it.row<{ n: number }>("SELECT count(*) AS n FROM subscriptions WHERE status = 'active' AND last_run IS NULL"))!.n;
	await runSubscriptions(it.env);
	expect(await never()).toBe(3);
	it.pass(6 * HOUR);
	await runSubscriptions(it.env);
	expect(await never()).toBe(0);
	for (const sub of subs) await subscribe(it.env, claude, { action: "remove", id: sub });
});
