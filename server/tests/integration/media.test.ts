import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, inject, test } from "vitest";
import { client } from "../../scripts/client.mjs";
import type { Attached, MediaDetail, MediaPage } from "../../web/types";
import { pdf, png } from "../files";

const origin = inject("origin");
const keys = inject("keys");
const library = client(origin, keys);
const run = promisify(execFile);
const stamp = Date.now();
let shade = 0;
const fresh = (width = 40, height = 30) => png(width, height, [++shade, stamp % 256, (stamp >> 8) % 256]);
const as = (lane: string): Record<string, string> => ({ Authorization: `Bearer ${keys[lane]}` });
const send = (name: string, body: BodyInit, more: Record<string, string> = {}, headers: Record<string, string> = as("owner")) =>
	fetch(`${origin}/media?${new URLSearchParams({ name, ...more })}`, { method: "PUT", headers, body });
const added = async (name: string, body: BodyInit, more = {}, headers = as("owner")) => {
	const reply = await send(name, body, more, headers);
	expect(reply.status, name).toBe(201);
	return ((await reply.json()) as { id: string }).id;
};
const file = (id: string, headers: Record<string, string> = {}, query = "") =>
	fetch(`${origin}/media/${id}/file${query}`, { headers: { ...as("owner"), ...headers } });

describe("an agent", () => {
	test("sends a folder to one address with curl, sees a picture, and fetches the file by a link that needs no key", async () => {
		const folder = mkdtempSync(join(tmpdir(), "hartlib-send-"));
		try {
			const picture = fresh(2000, 1000);
			writeFileSync(join(folder, "north light.png"), picture);
			writeFileSync(join(folder, "tides.pdf"), pdf(`The tide table for ${stamp}.`));
			const opened = await library.call("claude", "media", { action: "upload", collection: "Coast", tags: ["harbour"] });
			const address = opened.text.match(/http\S+\/upload\/[a-f0-9]{64}\//)![0];
			const said: string[] = [];
			for (const name of ["north light.png", "tides.pdf"]) said.push((await run("curl", ["-sS", "-T", join(folder, name), address])).stdout);
			expect(said).toEqual([
				`${said[0]!.match(/^M\d+/)![0]} kept: "north light" (image); sha256 ${createHash("sha256").update(picture).digest("hex")}\n`,
				expect.stringMatching(/^M\d+ kept: "tides" \(document\); \d+ characters/),
			]);
			writeFileSync(join(folder, "quay.png"), fresh());
			const own = new URLSearchParams({ title: "The quay", describe: "Wet stone steps.", tags: "steps" });
			const quay = (await run("curl", ["-sS", "-T", join(folder, "quay.png"), `${address}quay.png?${own}`])).stdout.match(/^M\d+/)![0];
			expect((await library.call("claude", "read", { id: quay })).text).toMatch(
				/The quay\n[\s\S]*collection: Coast\ntags: harbour, steps\n.*Wet stone steps\./,
			);

			const [light, tides] = said.map((line) => line.match(/M\d+/)![0]) as [string, string];

			const { result } = await library.rpc("codex", "tools/call", { name: "read", arguments: { id: light } });
			expect(result.content.map((part: { type: string; mimeType?: string }) => part.mimeType ?? part.type)).toEqual(["text", "image/webp"]);
			expect(result.content[0].text).toContain("collection: Coast\ntags: harbour");
			const link = result.content[0].text.match(/"(http\S+key=\w+)"/)![1];
			expect(new Uint8Array(await (await fetch(link)).arrayBuffer())).toEqual(picture);
			expect((await fetch(link.replace(light, tides))).status, "a link opens one item").toBe(401);
			expect((await fetch(link.replace(/until=\d+/, "until=9999999999999"))).status, "and not for longer").toBe(401);
			expect((await library.call("claude", "search", { query: `tide table ${stamp}` })).text).toContain(tides);

			const capture = await library.call("claude", "capture", { url: `https://example.com/${stamp}`, title: "x", why: "x", rating: 3, upload: true });
			const theirs = capture.text.match(/http\S+\/upload\/[a-f0-9]{64}/)![0];
			expect((await fetch(`${theirs}/x.png`, { method: "PUT", body: "x" })).status, "a source's address takes no media").toBe(404);
			expect((await fetch(address.slice(0, -1), { method: "PUT", body: "x" })).status, "nor the other way about").toBe(404);
		} finally {
			rmSync(folder, { recursive: true, force: true });
		}
	});

	test("places, attaches and is refused through the media tool", async () => {
		const id = await added("map.png", fresh());
		const filed = await library.call("claude", "file", {
			what: "book",
			kind: "study",
			title: `Coast ${stamp}`,
			text: "## Abstract\n\nA coast.\n\n## Places\n\nRock.",
		});
		const book = filed.text.match(/B\d{4,}/)![0];
		expect((await library.call("claude", "media", { action: "attach", id, book, chapter: "Places", caption: "From the sea" })).text).toContain(
			`${id} attached`,
		);
		expect((await library.call("companion", "read", { id: book, chapter: "Places" })).text).toContain("(caption: From the sea)");
		expect(await library.call("claude", "media", { action: "delete", id })).toMatchObject({ refused: true });
		expect(await library.call("companion", "media", { action: "upload" })).toMatchObject({ refused: true });
	});
});

describe("a file sent over HTTP", () => {
	test("is refused before it is read when it has nowhere to go or no one to answer for it", async () => {
		expect((await send("x.png", fresh(), {}, {})).status).toBe(401);
		expect((await send("x.png", fresh(), {}, as("companion"))).status).toBe(422);
		expect((await send("x.png", fresh(), {}, { ...as("owner"), Origin: "https://evil.test" })).status).toBe(403);
		expect((await send("x.png", "")).status).toBe(400);
		expect((await send("", "x")).status).toBe(400);
		const lost = await send("x.png", fresh(), { book: "B9999", chapter: "Places" });
		expect([lost.status, await lost.text()]).toEqual([422, "REFUSED: no book B9999.\n"]);
	});

	test("comes back whole, in pieces, or to be saved under its own name", async () => {
		const id = await added("Übersicht “1”.mp4", "0123456789".repeat(3) + stamp);
		const whole = await file(id);
		expect([whole.status, whole.headers.get("content-type"), whole.headers.get("accept-ranges")]).toEqual([200, "video/mp4", "bytes"]);
		const part = await file(id, { Range: "bytes=5-9" });
		expect([part.status, part.headers.get("content-range"), await part.text()]).toEqual([206, expect.stringMatching(/^bytes 5-9\/\d+$/), "56789"]);
		expect(await (await file(id, { Range: "bytes=-4" })).text()).toBe(String(stamp).slice(-4));
		expect((await file(id, { Range: "bytes=900-" })).status).toBe(416);
		const saved = (await file(id, {}, "?download")).headers.get("content-disposition");
		expect(saved).toMatch(/^attachment; filename\*=UTF-8''/);
		expect(decodeURIComponent(saved!.split("''")[1]!)).toBe("Übersicht “1”.mp4");
	});

	test("never runs in the reading room, whatever it holds", async () => {
		const script = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(${stamp})</script></svg>`;
		const drawing = await file(await added("logo.svg", script));
		expect(drawing.headers.get("content-security-policy")).toMatch(/default-src 'none'.*sandbox/);
		const page = await file(await added("page.html", `<script>alert(${stamp})</script>`));
		expect(page.headers.get("content-type")).toBe("text/plain; charset=utf-8");
		const unknown = await file(await added("tool.bin", `x${stamp}`, {}, { ...as("owner"), "Content-Type": "text/x<script>" }));
		expect(unknown.headers.get("content-disposition")).toMatch(/^attachment/);
		for (const reply of [drawing, page, unknown]) expect(reply.headers.get("x-content-type-options")).toBe("nosniff");
	});

	test("a document an agent added is closed to a reader, and the owner's is open", async () => {
		const own = await added("own.md", `own ${stamp}`);
		const theirs = await added("theirs.md", `theirs ${stamp}`, {}, as("claude"));
		const look = async (id: string) => (await fetch(`${origin}/media/${id}/file`, { headers: as("companion") })).status;
		expect([await look(own), await look(theirs)]).toEqual([200, 403]);
		expect((await fetch(`${origin}/media/${own}/file`)).status).toBe(401);
	});
});

describe("the reading room", () => {
	let read: Awaited<ReturnType<typeof library.reader>>;
	let companion: typeof read;
	let book: string;
	beforeAll(async () => {
		[read, companion] = await Promise.all([library.reader("owner"), library.reader("companion")]);
		const filed = await library.call("claude", "file", {
			what: "book",
			kind: "study",
			title: `Bible ${stamp}`,
			text: "## Abstract\n\nA game.\n\n## Mara\n\nA baker.",
		});
		book = filed.text.match(/B\d{4,}/)![0];
	});
	const post = (reader: typeof read, path: string, body: object, headers = {}) => reader(path, { method: "POST", body: JSON.stringify(body), headers });

	test("shows a data file as a table, and gathers by tag and in the order of titles", async () => {
		const collection = `Rules ${stamp}`;
		const rules = await added("rules.tsv", `id\tname\n${Array.from({ length: 250 }, (_, i) => `r${i}\tRule ${i} ${stamp}`).join("\n")}`, {
			collection,
			tags: "rules,numbers",
		});
		const plan = await added("a plan.md", `# Plan ${stamp}`, { collection, tags: "rules" });
		const shown = (await (await read(`/api/media/${rules}`)).json()) as MediaDetail;
		expect(shown.html).toContain("<th>id</th><th>name</th>");
		expect(shown.html).toContain(`<td>r199</td><td>Rule 199 ${stamp}</td>`);
		expect(shown.html).not.toContain("<td>r200</td>");
		expect(shown.html).toContain("These are the first 200 rows.");
		const list = async (more: object) => (await (await read(`/api/media?${new URLSearchParams({ in: collection, ...more })}`)).json()) as MediaPage;
		expect((await list({ by: "title" })).items.map((item) => item.id)).toEqual([plan, rules]);
		expect((await list({ tag: "numbers" })).items.map((item) => item.id)).toEqual([rules]);
		expect((await list({})).tags).toEqual([
			{ name: "rules", count: 2 },
			{ name: "numbers", count: 1 },
		]);
	});

	test("lists, opens, describes, attaches and deletes", async () => {
		const reply = await read(`/media?${new URLSearchParams({ name: "sketch.png", collection: `Bible ${stamp}`, book, chapter: "Mara" })}`, {
			method: "PUT",
			body: fresh(),
		});
		const { id } = (await reply.json()) as { id: string };
		const attached = async () => (await (await read(`/api/attached/${book}`)).json()) as Attached;
		expect(await attached()).toMatchObject({ [`${book}/Mara`]: [{ id, title: "sketch", picture: true }] });
		expect(await (await read(`/b/${book}/mara`)).text()).toContain(`src="/media/${id}/small"`);

		const saved = await post(read, `/api/media/${id}`, { title: "Mara", description: `Green cloak ${stamp}`, collection: `Bible ${stamp}`, tags: ["mara"] });
		expect((await saved.json()) as MediaDetail).toMatchObject({
			title: "Mara",
			tags: ["mara"],
			places: [{ book, chapter: "Mara", key: "mara", inText: false }],
		});
		const list = (await (await read(`/api/media?${new URLSearchParams({ q: `cloak ${stamp}`, in: `bible ${stamp}`, type: "image" })}`)).json()) as MediaPage;
		expect(list).toMatchObject({ total: 1, items: [{ id }] });
		expect(await (await read(`/media/${id}`)).text()).toContain(`<title>Mara · Hartlib</title>`);

		expect((await post(read, "/api/attach", { media: id, book, chapter: "Nowhere" })).status).toBe(422);
		expect((await post(read, "/api/attach", { media: id, book, chapter: "Abstract" })).status).toBe(200);
		expect((await post(read, "/api/detach", { media: id, book, chapter: "Mara" })).status).toBe(200);
		expect(Object.keys(await attached())).toEqual([`${book}/Abstract`]);
		expect((await read(`/api/media/${id}`, { method: "DELETE" })).status).toBe(200);
		expect(await attached()).toEqual({});
		expect((await read(`/media/${id}`)).headers.get("location")).toBe(`${origin}/media`);
	});

	test("lets a reader look and change nothing, and another site do neither", async () => {
		const id = await added("look.png", fresh());
		expect((await companion(`/media/${id}/small`)).status).toBe(200);
		expect((await companion(`/api/media/${id}`)).status).toBe(200);
		const page = await (await companion(`/media/${id}`)).text();
		expect(page).not.toMatch(/aria-label="Delete"|Describe it|Add files/);
		expect((await post(companion, `/api/media/${id}`, { title: "x" })).status).toBe(422);
		expect((await companion(`/api/media/${id}`, { method: "DELETE" })).status).toBe(422);
		expect((await post(read, `/api/media/${id}`, { title: "x" }, { Origin: "https://evil.test" })).status).toBe(403);
		expect((await read(`/api/media/${id}`, { method: "DELETE", headers: { Origin: "https://evil.test" } })).status).toBe(403);
	});
});

test("the owner sends a folder from the command line, twice without doubling, its folders as tags", async () => {
	const folder = mkdtempSync(join(tmpdir(), "hartlib-folder-"));
	try {
		mkdirSync(join(folder, "characters/mara"), { recursive: true });
		writeFileSync(join(folder, "characters/mara/front.png"), fresh());
		writeFileSync(join(folder, "notes.md"), `# Notes ${stamp}`);
		writeFileSync(join(folder, ".DS_Store"), "x");
		const script = join(import.meta.dirname, "../../scripts/upload-media.mjs");
		const upload = (...more: string[]) =>
			run(process.execPath, [script, folder, "--collection", `Folder ${stamp}`, "--origin", origin, "--keys-file", inject("keysFile"), ...more]);
		expect((await upload("--dry-run")).stdout).toMatch(/front\.png {2}\[characters, mara\]\n.*notes\.md\n2 files would be sent/);
		expect((await upload()).stdout).toContain("2 added, 0 already held, 0 already sent, 0 failed");
		expect((await upload()).stdout).toContain("0 added, 2 already held, 0 already sent, 0 failed");
		const listed = await library.call("companion", "read", { list: "media", collection: `Folder ${stamp}`, tag: "mara" });
		expect(listed.text).toMatch(/\[image; Folder \d+; characters, mara\] front/);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});

test("a manifest sends each file with what is known of it, onto its page in order, and sends only what changed the next time", async () => {
	const folder = mkdtempSync(join(tmpdir(), "hartlib-manifest-"));
	try {
		const filed = await library.call("claude", "file", {
			what: "book",
			kind: "study",
			title: `Atlas ${stamp}`,
			text: "## Abstract\n\nAn atlas.\n\n## Capes\n\nTwo.",
		});
		const book = filed.text.match(/B\d{4,}/)![0];
		for (const name of ["one.png", "two.png", "three.png"]) writeFileSync(join(folder, name), fresh());
		const long = `A cape at ${stamp}. ${"Grey water. ".repeat(600)}`;
		const list: Array<Record<string, unknown>> = [
			{ path: "one.png", title: "First cape", describe: long, tags: ["cape"], book, chapter: "Capes", caption: "North" },
			{ path: "two.png", title: "Second cape", describe: "A low cape.", book, chapter: "Capes" },
			{ path: "three.png", collection: `Atlas ${stamp}` },
		];
		const [manifest, out] = [join(folder, "files.json"), join(folder, "ids.json")];
		const script = join(import.meta.dirname, "../../scripts/upload-media.mjs");
		const upload = async () => {
			writeFileSync(manifest, JSON.stringify(list));
			return (await run(process.execPath, [script, "--manifest", manifest, "--out", out, "--origin", origin, "--keys-file", inject("keysFile")])).stdout;
		};
		expect(await upload()).toContain("3 added, 0 already held, 0 already sent, 0 failed");
		const ids = (JSON.parse(readFileSync(out, "utf8")) as Array<{ id: string }>).map((entry) => entry.id);
		const page = (await library.call("companion", "read", { id: book, chapter: "Capes" })).text;
		expect(page).toMatch(new RegExp(`${ids[0]} .*First cape.*\\(caption: North\\)\\n +${ids[1]} .*Second cape: A low cape`));
		expect((await library.call("claude", "read", { id: ids[0]! })).text).toContain(long.trim());
		list[2]!.title = "Third";
		expect(await upload()).toContain("0 added, 1 already held, 2 already sent, 0 failed");
		list.push({ path: "gone.png" });
		await expect(upload()).rejects.toThrow(/not there, so nothing was sent:\n.*gone\.png/);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
