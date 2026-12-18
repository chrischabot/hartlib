import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, expect, test } from "vitest";
import { client } from "../../scripts/client.mjs";
import { isolatedEnv, startLocal } from "../../scripts/local-server.mjs";

// The owner's scripts change lanes and replace records, so they get a library of their own.
let local: Awaited<ReturnType<typeof startLocal>>;
let home: string;
const server = join(import.meta.dirname, "../..");
const script = (name: string, ...args: string[]) =>
	promisify(execFile)(process.execPath, [join(server, "scripts", name), ...args], { cwd: server, env: isolatedEnv(home) });
const lanes = (...args: string[]) => script("lanes.mjs", "--local", "--persist-to", local.state, "--keys-file", local.keysFile, ...args);
const keys = (): Record<string, string> => JSON.parse(readFileSync(local.keysFile, "utf8"));

beforeAll(async () => {
	home = mkdtempSync(join(tmpdir(), "hartlib-owner-"));
	local = await startLocal();
});
afterAll(async () => {
	await local?.stop();
	rmSync(home, { recursive: true, force: true });
});

test("a rotated key replaces the old one at once, and the others keep working", async () => {
	const before = keys();
	const { stdout } = await lanes("--rotate", "codex");
	const after = keys();
	expect(stdout).toContain("codex (openai, researcher): new key");
	expect(stdout).not.toContain(after.codex);
	expect((await client(local.origin, before).rpc("codex", "tools/list", {})).status).toBe(401);
	expect((await client(local.origin, after).rpc("codex", "tools/list", {})).status).toBe(200);
	expect(after.claude).toBe(before.claude);
});

test("a lane is added by name, with the scope it was given", async () => {
	await lanes("visitor:someone:reader");
	expect((await client(local.origin, keys()).call("visitor", "brief")).text).toContain("lane visitor, family someone, a reader");
	await expect(lanes("visitor:someone:king")).rejects.toThrow(/write name:family:scope/);
});

test("a wake address is set and cleared", async () => {
	const ask = async () =>
		(await client(local.origin, keys()).call("claude", "request", { action: "new", to: "gemini", kind: "question", what: "Is it so?", done_when: "Answered." }))
			.text;
	await lanes("--wake", "gemini=http://127.0.0.1:9/wake");
	expect(await ask()).toContain("gemini told through the dispatcher");
	await lanes("--wake", "gemini=");
	expect(await ask()).not.toContain("dispatcher");
});

test("a folder library is brought in whole, twice without doubling, and its planted misquotation is found", async () => {
	const bring = () =>
		script("import-library.mjs", "--origin", local.origin, "--keys-file", local.keysFile, "--library", join(server, "../handbook/trial/seed"));
	const first = await bring();
	const again = await bring();
	expect(again.stdout).toBe(first.stdout);
	const library = client(local.origin, keys());
	const counts = (await library.call("claude", "brief")).text.match(/holds (\d+) sources, (\d+) facts .*, (\d+) books/)!.slice(1);
	expect(counts).toEqual(["3", "4", "1"]);
	expect((await library.call("claude", "read", { id: "B0001" })).text).toContain("Parcelbot (fixture): dossier");
	expect((await library.call("claude", "read", { id: "I0001" })).text).toContain("--- notebook");
	const filed = await library.call("claude", "file", { what: "note", text: "Filed after the import." });
	expect(filed.refused, "new ids do not collide with imported ones").toBe(false);

	const audit = await script("check.mjs", "--origin", local.origin, "--keys-file", local.keysFile).catch((error) => error);
	expect(audit.stdout).toMatch(/^problem: F\d{4}: its passage is not in S\d{4}\n4 facts checked, against \d+ readings of a stored copy, 1 problems\n$/);
	expect(audit.code).toBe(1);

	const live = await script("check-live.mjs", "--origin", local.origin, "--keys-file", local.keysFile).catch((error) => error);
	expect(live.stdout).toMatch(
		/^ok {3}it answers\nok {3}a stranger is refused\nFAIL search finds by meaning: .*\nok {3}a search answers in good time: .*\nok {3}the brief names the tools there are: .*\nok {3}a chapter and its evidence arrive quickly/,
	);
	expect(live.code, "a local library has no index by meaning, and the check says so").toBe(1);
});
