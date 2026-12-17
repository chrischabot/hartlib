import { beforeAll, describe, expect, inject, test } from "vitest";
import { client } from "../../scripts/client.mjs";

const origin = inject("origin");
const keys = inject("keys");
const library = client(origin, keys);
const get = (path: string) => fetch(`${origin}${path}`, { redirect: "manual" });

describe("signing in", () => {
	test("a stranger is sent to sign in and given nothing", async () => {
		const page = await get("/b/B0001/pricing?x=1");
		expect(page.status).toBe(303);
		expect(page.headers.get("location")).toBe(`${origin}/signin?next=%2Fb%2FB0001%2Fpricing%3Fx%3D1`);
		expect((await get("/api/shelves")).status).toBe(401);
		expect((await get("/admin/check")).status).toBe(401);
		expect((await get("/blob/S0001")).status).toBe(401);
	});

	test("a wrong key is refused and sets no session", async () => {
		const reply = await library.signIn("hl_owner_wrong");
		expect(reply.status).toBe(401);
		expect(reply.headers.get("set-cookie")).toBeNull();
	});

	test("a lane key signs in to the address asked for", async () => {
		const reply = await library.signIn(keys.owner, "/b/B0001");
		expect(reply.status).toBe(303);
		expect(reply.headers.get("location")).toBe("/b/B0001");
		expect(reply.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Lax/);
	});

	test.each(["//evil.test", "/\\evil.test", "/\t/evil.test", "https://evil.test"])("signing in never leads to another site: %j", async (next) => {
		expect((await library.signIn(keys.owner, next)).headers.get("location")).toBe("/");
		const read = await library.reader("owner");
		const signedIn = await read(`/signin?next=${encodeURIComponent(next)}`);
		expect(signedIn.headers.get("location")).toBe(`${origin}/`);
	});

	test("a forged session is a stranger's", async () => {
		const page = await fetch(`${origin}/`, {
			redirect: "manual",
			headers: { Cookie: `hartlib=${encodeURIComponent(`v2|x@y|owner|${Date.now() + 1e9}|${"0".repeat(64)}`)}` },
		});
		expect(page.status).toBe(303);
	});
});

describe("reading", () => {
	const stamp = Date.now().toString(36);
	const title = `Reading <b>room</b> ${stamp}`;
	let read: Awaited<ReturnType<typeof library.reader>>;
	let book: string;
	let source: string;

	beforeAll(async () => {
		const text = `Parcelbot ${stamp} returns a parcel within two days. `.repeat(6);
		source = (
			await library.call("claude", "capture", { url: `https://example.com/returns-${stamp}`, title: "Returns", why: "test", rating: 4, text })
		).text.match(/S\d{4,}/)![0];
		const fact = (
			await library.call("claude", "file", {
				what: "fact",
				fact: {
					text: `Parcelbot ${stamp} returns a parcel within two days.`,
					label: "source_claim",
					attribution: "Returns page",
					evidence: { kind: "quotation", source, quote: "returns a parcel within two days", origin: "Parcelbot" },
				},
			})
		).text.match(/F\d{4,}/)![0];
		const filed = await library.call("claude", "file", {
			what: "book",
			kind: "study",
			title,
			text: `## Abstract\n\nReturns take two days.[^${fact}]\n\n## What users say\n\n<script>alert(1)</script> **Good.**\n`,
		});
		book = filed.text.match(/B\d{4,}/)![0];
		read = await library.reader("owner");
	});

	test("a chapter arrives complete, with the book's text escaped", async () => {
		const page = await read(`/b/${book}/what-users-say`);
		expect(page.status).toBe(200);
		expect(page.headers.get("content-security-policy")).toContain("script-src 'self'");
		const html = await page.text();
		expect(html).toContain("<strong>Good.</strong>");
		expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
		expect(html).not.toMatch(/<script>alert|<b>room/);
	});

	test("the script the page names is served", async () => {
		const html = await (await read("/")).text();
		const script = html.match(/src="(\/assets\/app-[0-9a-f]+\.js)"/)?.[1];
		expect((await get(script!)).status).toBe(200);
	});

	test("search finds the book", async () => {
		const hits = (await (await read(`/api/search?q=${stamp}`)).json()) as Array<{ book: string }>;
		expect(hits.map((hit) => hit.book)).toContain(book);
	});

	test("a chapter marked read stays read", async () => {
		const saved = await read("/api/marks", { method: "POST", body: JSON.stringify({ book, chapter: "Abstract", edition: 1, read: true }) });
		expect(saved.status).toBe(200);
		expect(await (await read(`/api/marks/${book}`)).json()).toMatchObject({ chapters: { Abstract: 1 } });
	});

	test("a revised chapter is marked unread until it is read", async () => {
		const filed = await library.call("claude", "file", {
			what: "book",
			kind: "study",
			title: `Dots ${stamp}`,
			text: "## Abstract\n\nDots.\n\n## What users say\n\nGood.\n",
		});
		const book = filed.text.match(/B\d{4,}/)![0];
		const dots = async () => ((await (await read(`/b/${book}`)).text()).match(/aria-label="Unread"/g) ?? []).length;
		const edition = async () =>
			((await (await read(`/api/marks/${book}`)).json()) as { chapters: Record<string, number>; baseline: number }).chapters["What users say"];
		for (const chapter of ["Abstract", "What users say"]) await read("/api/marks", { method: "POST", body: JSON.stringify({ book, chapter, edition: 1 }) });
		expect(await dots()).toBe(0);
		await library.call("codex", "file", {
			what: "chapter",
			book,
			chapter: "What users say",
			base_edition: 1,
			text: "Better now. <i>Really.</i>",
			note: "Users changed their minds.",
		});
		expect(await dots()).toBe(1);
		expect(await (await read("/")).text()).toContain("Users changed their minds.");
		await read("/api/marks", { method: "POST", body: JSON.stringify({ book, chapter: "What users say", edition: 2 }) });
		expect(await dots()).toBe(0);
		expect(await edition()).toBe(2);
		await read("/api/marks", { method: "POST", body: JSON.stringify({ book, chapter: "What users say", edition: 2, read: false }) });
		expect(await dots()).toBe(1);
	});

	test("another site cannot write in the reader's name", async () => {
		const reply = await read("/api/marks", {
			method: "POST",
			headers: { Origin: "https://evil.test" },
			body: JSON.stringify({ book, chapter: "Abstract", edition: 1 }),
		});
		expect(reply.status).toBe(403);
	});

	test("a passage is shown in its source to the owner and never to a reader lane", async () => {
		const ask = { method: "POST", body: JSON.stringify({ source, quote: "returns a parcel within two days" }) };
		expect(await (await read("/api/excerpt", ask)).json()).toMatchObject({ match: "returns a parcel within two days" });
		const companion = await library.reader("companion");
		expect(await (await companion("/api/excerpt", ask)).json()).toBeNull();
	});

	test.each(["/b/B0001/%E0%A4%A", "/nowhere", "/b/not-a-book"])("an address that names nothing is not found: %s", async (path) => {
		expect((await read(path)).status).toBe(404);
	});
});
