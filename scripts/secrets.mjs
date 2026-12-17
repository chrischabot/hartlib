#!/usr/bin/env node
// Scans for secrets in exactly what git would publish: tracked files and new ones that are not ignored, as they are now.
// Rules are in .gitleaks.toml; findings reviewed and accepted are in .gitleaksignore.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set([".git", "node_modules", ".wrangler", "__pycache__", "public"]);
const SKIP_FILES = new Set([
	"server/src/handbook.gen.ts",
	"server/src/reader/assets.gen.ts",
	"server/.web-meta.json",
	"server/.dev.vars",
	"server/.dev.keys.json",
	"server/wrangler.local.json",
	"server/wrangler.private.jsonc",
]);

function walkFiles(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = join(dir, entry.name);
		const rel = relative(repo, full).split(sep).join("/");
		if (entry.isDirectory()) walkFiles(full, out);
		else if (!SKIP_FILES.has(rel)) out.push(rel);
	}
	return out;
}

const copy = mkdtempSync(join(tmpdir(), "hartlib-secrets-"));
let status = 1;
try {
	const files = (
		existsSync(join(repo, ".git"))
			? execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: repo, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0")
			: walkFiles(repo)
	).filter((f) => f && existsSync(join(repo, f)));
	for (const file of files) cpSync(join(repo, file), join(copy, file));
	const scan = spawnSync("gitleaks", ["dir", ".", "--no-banner", "--redact", "--verbose", "--log-level", "warn"], { cwd: copy, stdio: "inherit" });
	if (scan.error?.code === "ENOENT") console.error("gitleaks is not installed, so nothing was checked. Install it: brew install gitleaks");
	else if (scan.status)
		console.error(
			"A secret would be published. Remove it and rotate it. If it is only text in a captured page, add its Fingerprint to .gitleaksignore with the reason.",
		);
	else console.log(`no secrets in ${files.length} files`);
	status = scan.status ?? 1;
} finally {
	rmSync(copy, { recursive: true, force: true });
}
process.exitCode = status;
