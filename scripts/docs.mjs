#!/usr/bin/env node
// Checks that what the documentation points at exists: relative links, and the scripts its commands run.
// The trial records are historical runs, so they are not held to this.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_MARKDOWN = new Set(["README.md", "DESIGN.md", "AGENTS.md"]);
const SKIP_DIRS = new Set([".git", "node_modules", ".wrangler", "__pycache__", "public"]);

function walkMarkdown(dir, out = []) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue;
		const full = join(dir, entry.name);
		if (entry.isDirectory()) walkMarkdown(full, out);
		else if (entry.name.endsWith(".md")) out.push(relative(repo, full).split(sep).join("/"));
	}
	return out;
}

const listed = existsSync(join(repo, ".git"))
	? execFileSync("git", ["ls-files", "-co", "--exclude-standard", "--", "*.md"], { cwd: repo, encoding: "utf8" }).split("\n")
	: walkMarkdown(repo);
const files = listed.filter((f) => f && !/^trials\//.test(f) && existsSync(join(repo, f)));
const scripts = new Set(Object.keys(JSON.parse(readFileSync(join(repo, "server/package.json"), "utf8")).scripts));
const PNPM_COMMANDS = new Set(["install", "exec", "run", "add", "audit"]);
const problems = [];

for (const file of files) {
	const text = readFileSync(join(repo, file), "utf8");
	if (!file.includes("/") && !ROOT_MARKDOWN.has(file)) {
		problems.push(`${file}: a new Markdown file at the root. Put it in docs/, or in the README of the directory it describes.`);
	}
	// ![caption](M0001) places a media item in a book. The handbook shows how it is written.
	for (const [, target] of text.matchAll(/\]\((?![a-z]+:|#|\/|M\d{4}\))([^)\s#]+)(?:#[^)]*)?\)/g)) {
		if (!existsSync(resolve(repo, dirname(file), decodeURI(target))))
			problems.push(`${file}: links to ${target}, which does not exist. Correct the path or remove the link.`);
	}
	if (file.startsWith("handbook/skills/")) continue;
	for (const [, script] of text.matchAll(/\b(?:node|sh|python3) ((?:[\w.-]+\/)+[\w.-]+\.(?:mjs|sh|py))/g)) {
		if (![dirname(file), ".", "server"].some((base) => existsSync(join(repo, base, script))))
			problems.push(`${file}: runs ${script}, which does not exist. Correct the command.`);
	}
	for (const [, name] of text.matchAll(/(?:^|`)pnpm (?:run )?([a-z][a-z:-]*)/gm)) {
		if (!scripts.has(name) && !PNPM_COMMANDS.has(name))
			problems.push(`${file}: runs pnpm ${name}, which server/package.json does not define. Correct the command.`);
	}
}

for (const problem of problems) console.error(problem);
if (problems.length) process.exit(1);
console.log(`${files.length} documents point at things that exist`);
