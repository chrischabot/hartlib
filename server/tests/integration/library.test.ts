import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, inject, test } from "vitest";
import { client } from "../../scripts/client.mjs";

const origin = inject("origin");
const library = client(origin, inject("keys"));

test("the library's rules hold over MCP, and the catalogue then checks clean", async () => {
	const script = join(import.meta.dirname, "../../scripts/smoke.mjs");
	const { stdout } = await promisify(execFile)(process.execPath, [script, "--origin", origin, "--keys-file", inject("keysFile")]).catch((error) => error);
	expect(stdout.split("\n").filter((line: string) => line && !line.startsWith("ok"))).toEqual([expect.stringMatching(/^Local burst/), "all checks passed"]);

	const audit = await fetch(`${origin}/admin/check`, { headers: { Authorization: `Bearer ${inject("keys").owner}` } });
	expect(await audit.json()).toMatchObject({ problems: [] });
});

test("the tools and their arguments are the ones connected agents were told about", async () => {
	const { result } = await library.rpc("claude", "tools/list", {});
	const contract = Object.fromEntries(
		result.tools.map((tool: { name: string; inputSchema: unknown; annotations: unknown }) => [
			tool.name,
			{ annotations: tool.annotations, input: withoutProse(tool.inputSchema) },
		]),
	);
	await expect(`${JSON.stringify(contract, null, 2)}\n`).toMatchFileSnapshot("../golden/__snapshots__/tools.json");
});

test("a client that listens is not told of a change that did not happen, which would have it connect again without end", async () => {
	const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
	const stop = new AbortController();
	const stream = await fetch(`${origin}/mcp`, {
		method: "POST",
		signal: stop.signal,
		headers: {
			Authorization: `Bearer ${inject("keys").claude}`,
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": "2026-07-28",
			"Mcp-Method": "subscriptions/listen",
		},
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "subscriptions/listen", params: { notifications: { toolsListChanged: true }, _meta: meta } }),
	});
	expect(stream.status).toBe(200);
	const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
	let heard = "";
	const listen = (async () => {
		for (let next = await reader.read(); !next.done; next = await reader.read()) heard += next.value;
	})().catch(() => undefined);
	await new Promise((resolve) => setTimeout(resolve, 1000));
	stop.abort();
	await listen;
	expect(heard).toContain("notifications/subscriptions/acknowledged");
	expect(heard).not.toContain("list_changed");
});

test("a page is stored whole even when it writes a character that does not exist", async () => {
	const url = `https://example.com/entities-${Date.now()}`;
	const opened = await library.call("claude", "capture", { url, title: "Entities", why: "test", rating: 3, upload: true });
	const address = opened.text.match(/http:\/\/\S+\/upload\/[a-f0-9]+/)?.[0];
	const sent = await fetch(address!, {
		method: "PUT",
		headers: { "Content-Type": "text/html" },
		body: `<p>Before &#9999999; &amp; after.</p><script>hidden()</script><p>${"Filler. ".repeat(40)}</p>`,
	});
	expect(sent.status).toBe(200);
	const stored = await library.call("claude", "capture", { url, title: "Entities", why: "test", rating: 3, upload_id: opened.text.match(/U\d{4,}/)?.[0] });
	expect(stored).toMatchObject({ refused: false });
	const copy = await library.call("claude", "read", { id: stored.text.match(/S\d{4,}/)?.[0] });
	expect(copy.text).toContain("Before &#9999999; & after.");
	expect(copy.text).not.toContain("hidden()");
});

test("an uploaded image is shown to researchers as an image, and to nobody as a page", async () => {
	const keep = async (type: string, bytes: string | Uint8Array<ArrayBuffer>, more: object) => {
		const url = `https://example.com/image-${crypto.randomUUID()}`;
		const about = { url, title: "Upload", why: "test", rating: 3, ...more };
		const opened = await library.call("claude", "capture", { ...about, upload: true });
		const address = opened.text.match(/http:\/\/\S+\/upload\/[a-f0-9]+/)![0];
		expect((await fetch(address, { method: "PUT", headers: { "Content-Type": type }, body: bytes })).status).toBe(200);
		const upload_id = opened.text.match(/U\d{4,}/)![0];
		const source = (await library.call("claude", "capture", { ...about, upload_id })).text.match(/S\d{4,}/)![0];
		expect((await library.call("claude", "capture", { ...about, url: `${url}-2`, upload_id })).text, "an upload is used once").toContain("has no file yet");
		return source;
	};
	const blob = (source: string, lane: string) => fetch(`${origin}/blob/${source}`, { headers: { Authorization: `Bearer ${inject("keys")[lane]}` } });
	const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
	const describe = "A returns form with one field, Order number, and a blue button that reads Request collection.";
	const image = await keep("image/png", png, { describe });
	const shown = await blob(image, "codex");
	expect(shown.headers.get("content-type")).toBe("image/png");
	expect(new Uint8Array(await shown.arrayBuffer())).toEqual(png);
	expect((await blob(image, "companion")).status).toBe(401);

	const page = await keep("text/html", `<script>alert(1)</script><p>${"A saved page. ".repeat(20)}</p>`, {});
	const stored = await blob(page, "codex");
	expect(stored.headers.get("content-type")).toBe("text/plain; charset=utf-8");
	expect(stored.headers.get("x-content-type-options")).toBe("nosniff");
});

test("an upload address takes one kind of request, and only while it is known", async () => {
	expect((await fetch(`${origin}/upload/${"0".repeat(64)}`, { method: "PUT", body: "x" })).status).toBe(404);
	expect((await fetch(`${origin}/upload/${"0".repeat(64)}`)).status).toBe(405);
});

test("a malformed fact is refused with the part that is wrong, and the rest of its batch is filed", async () => {
	const absence = {
		text: "No price is published.",
		label: "verified",
		attribution: "the shop",
		evidence: { kind: "absence", searched: "the shop", date: "2026-12-01" },
	};
	const reply = await library.call("claude", "file", { what: "facts", facts: [absence, { ...absence, evidence: { kind: "derivation", facts: "F0001" } }] });
	expect(reply.text).toMatch(/REFUSED \(item 2, "No price is published\."\): fact\.evidence\.facts is not what the library expects/);
	expect(reply.text).toContain("1 of 2 filed");
});

/** Descriptions are wording, reviewed as prose; the contract is names, types, limits and what is required. */
function withoutProse(schema: unknown): unknown {
	if (Array.isArray(schema)) return schema.map(withoutProse);
	if (schema === null || typeof schema !== "object") return schema;
	return Object.fromEntries(
		Object.entries(schema).flatMap(([key, value]) => (key === "description" && typeof value === "string" ? [] : [[key, withoutProse(value)]])),
	);
}
