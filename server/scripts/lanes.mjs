// Creates lanes and their keys. A key is shown nowhere: it is written to the keys file (mode 600) and only its hash goes to the database.
//
//   node scripts/lanes.mjs --remote                       create the default lanes that do not exist yet
//   node scripts/lanes.mjs --remote pi:openai:researcher  create or change one lane (name:family:scope)
//   node scripts/lanes.mjs --remote --rotate codex        give a lane a new key
//   node scripts/lanes.mjs --local                        the same against the local dev database, keys in .dev.keys.json
//   --wake name=https://...                               set the address the dispatcher tells when a request arrives
//   --persist-to DIR                                      with --local: the database in DIR instead of .wrangler/state
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { configFile } from "./deployment.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const local = args.includes("--local");
if (!local && !args.includes("--remote")) {
	console.error("say --local or --remote");
	process.exit(2);
}
const flag = (name) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : undefined;
};
const keysFile = flag("--keys-file") ?? (local ? join(here, ".dev.keys.json") : join(homedir(), ".config", "hartlib", "keys.json"));

// A lane's family is the model family that speaks through it; it is recorded for provenance (any family may review).
// Cursor, Pi and opencode can run any model, so each is its own family until told otherwise.
const DEFAULTS = [
	"owner:owner:owner",
	"claude:anthropic:researcher",
	"codex:openai:researcher",
	"gemini:google:researcher",
	"cursor:cursor:researcher",
	"pi:pi:researcher",
	"opencode:opencode:researcher",
	"builder:reader:reader",
	"companion:reader:reader",
];
const valueFlags = new Set(["--keys-file", "--rotate", "--wake", "--persist-to"]);
const named = args.filter((a, i) => !a.startsWith("--") && !valueFlags.has(args[i - 1]));
const rotate = new Set(args.flatMap((a, i) => (a === "--rotate" ? [args[i + 1]] : [])));
const wakes = Object.fromEntries(args.flatMap((a, i) => (a === "--wake" ? [args[i + 1].split(/=(.*)/s).slice(0, 2)] : [])));

const keys = existsSync(keysFile) ? JSON.parse(readFileSync(keysFile, "utf8")) : {};
const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const statements = [];
const report = [];

for (const spec of named.length ? named : DEFAULTS) {
	const [name, family, scope] = spec.split(":");
	if (!name || !family || !["reader", "researcher", "owner"].includes(scope)) {
		console.error(`bad lane "${spec}"; write name:family:scope`);
		process.exit(2);
	}
	const fresh = !keys[name] || rotate.has(name);
	if (fresh) keys[name] = `hl_${name}_${randomBytes(24).toString("hex")}`;
	const hash = createHash("sha256").update(keys[name]).digest("hex");
	statements.push(
		`INSERT INTO lanes (name, family, scope, key_hash, created) VALUES (${quote(name)}, ${quote(family)}, ${quote(scope)}, ${quote(hash)}, ${quote(new Date().toISOString().slice(0, 10))}) ` +
			"ON CONFLICT (name) DO UPDATE SET family = excluded.family, scope = excluded.scope, key_hash = excluded.key_hash;",
	);
	report.push(`${name} (${family}, ${scope})${fresh ? ": new key" : ""}`);
}
for (const name of rotate) {
	if (!named.length && !DEFAULTS.some((d) => d.startsWith(`${name}:`))) {
		keys[name] = `hl_${name}_${randomBytes(24).toString("hex")}`;
		statements.push(`UPDATE lanes SET key_hash = ${quote(createHash("sha256").update(keys[name]).digest("hex"))} WHERE name = ${quote(name)};`);
		report.push(`${name}: new key`);
	}
}
for (const [name, address] of Object.entries(wakes)) {
	statements.push(`UPDATE lanes SET wake_url = ${address ? quote(address) : "NULL"} WHERE name = ${quote(name)};`);
	report.push(`${name}: wake address ${address ? "set" : "cleared"}`);
}

mkdirSync(dirname(keysFile), { recursive: true });
writeFileSync(keysFile, `${JSON.stringify(keys, null, 2)}\n`, { mode: 0o600 });
chmodSync(keysFile, 0o600);

const persist = local && flag("--persist-to") ? ["--persist-to", flag("--persist-to")] : [];
// Sent as a command, not a file: Wrangler's remote file import waits on a job that does not always report back.
execFileSync(
	join(here, "node_modules/.bin/wrangler"),
	["d1", "execute", "hartlib", ...(local ? ["--local", ...persist] : ["--remote", "--config", configFile]), "--yes", "--command", statements.join(" ")],
	{
		cwd: here,
		stdio: ["ignore", "ignore", "inherit"],
		timeout: 120_000,
	},
);
console.log(report.join("\n"));
console.log(`keys are in ${keysFile}`);
