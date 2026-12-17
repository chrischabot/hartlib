#!/usr/bin/env node
// Drives a real, empty library on this machine, to see a change working. docs/feature-map.md lists what to try.
//
//   node scripts/verify-app.mjs serve                          boot one and keep it until Ctrl-C
//   node scripts/verify-app.mjs call claude brief '{}'         call a tool as a lane, in another terminal
//   node scripts/verify-app.mjs get /b/B0001 [--lane owner] [--out page.html]
//   node scripts/verify-app.mjs smoke                          boot one, run scripts/smoke.mjs against it, stop
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { client } from "./client.mjs";
import { startLocal } from "./local-server.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const session = join(root, ".wrangler/verify.json");
const [command, ...args] = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

function running() {
	if (!existsSync(session)) {
		console.error("No library is running. Start one first: node scripts/verify-app.mjs serve");
		process.exit(1);
	}
	const { origin, keysFile } = JSON.parse(readFileSync(session, "utf8"));
	return client(origin, JSON.parse(readFileSync(keysFile, "utf8")));
}

if (command === "serve") {
	const local = await startLocal();
	mkdirSync(dirname(session), { recursive: true });
	writeFileSync(session, JSON.stringify({ origin: local.origin, keysFile: local.keysFile }));
	console.log(`library at ${local.origin}\nlane keys in ${local.keysFile} (the owner's signs in at ${local.origin}/signin)`);
	const idle = setInterval(() => {}, 60_000);
	for (const signal of ["SIGINT", "SIGTERM"]) {
		process.once(signal, async () => {
			clearInterval(idle);
			rmSync(session, { force: true });
			await local.stop();
		});
	}
} else if (command === "call" && args.length >= 2) {
	const { text, refused } = await running().call(args[0], args[1], JSON.parse(args[2] ?? "{}"));
	console.log(text);
	process.exitCode = refused ? 1 : 0;
} else if (command === "get" && args[0]) {
	const read = await running().reader(flag("--lane", "owner"));
	const response = await read(args[0]);
	const out = flag("--out");
	const body = await response.text();
	console.error(`${response.status} ${response.headers.get("location") ?? response.headers.get("content-type") ?? ""}`);
	if (out) writeFileSync(out, body);
	else console.log(body);
	process.exitCode = response.status < 400 ? 0 : 1;
} else if (command === "smoke") {
	const local = await startLocal();
	const result = spawnSync(process.execPath, [join(root, "scripts/smoke.mjs"), "--origin", local.origin, "--keys-file", local.keysFile], { stdio: "inherit" });
	await local.stop();
	process.exitCode = result.status ?? 1;
} else {
	console.error("usage: verify-app.mjs serve | call LANE TOOL [JSON] | get PATH [--lane NAME] [--out FILE] | smoke");
	process.exitCode = 2;
}
