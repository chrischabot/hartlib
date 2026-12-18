import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { expect, test } from "vitest";
import { localConfig } from "../../scripts/local-config.mjs";
import { HANDBOOK } from "../../src/handbook.gen";
import { CSS } from "../../src/reader/assets.gen";
import { TOOLS } from "../../src/views";

const repo = join(import.meta.dirname, "../../..");
const skills = readdirSync(join(repo, "handbook/skills")).filter((name) => name.startsWith("hartlib-"));
const agents = ["researcher", "reviewer"].map((role) => readFileSync(join(repo, `plugins/shared/agents/${role}.md`), "utf8").match(/^name: (\S+)$/m)?.[1]);
const wrangler = readFileSync(join(repo, "server/wrangler.jsonc"), "utf8");

test("every handbook text an agent is told to read is served", () => {
	const missing: string[] = [];
	for (const [path, text] of Object.entries(HANDBOOK)) {
		const home = path.match(/^skills\/([^/]+)\//)?.[1];
		for (const line of text.split("\n")) {
			const named = [...line.matchAll(/\bhartlib-(?:[a-z]+-)*[a-z]+\b(?=`|\/references)/g)].map((m) => m[0]);
			for (const name of named) if (!skills.includes(name) && !agents.includes(name)) missing.push(`${path} names ${name}`);
			for (const [whole, file] of line.matchAll(/references\/((?!file\.md)[a-z-]+\.md)/g)) {
				if (![home, ...named].some((skill) => HANDBOOK[`skills/${skill}/references/${file}`])) missing.push(`${path} names ${whole}`);
			}
		}
	}
	expect(missing).toEqual([]);
});

test("each skill is named after its directory and says when to use it", () => {
	for (const skill of skills) {
		const front = HANDBOOK[`skills/${skill}/SKILL.md`]?.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
		expect(front).toMatch(new RegExp(`^name: ${skill}$`, "m"));
		expect(front).toMatch(/^description: \S/m);
	}
});

test("the counts in the README files are true", () => {
	const words = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen"];
	const prompts = readdirSync(join(repo, "handbook/prompts")).length;
	const tools = Object.keys(JSON.parse(readFileSync(join(repo, "server/tests/golden/__snapshots__/tools.json"), "utf8"))).length;
	for (const file of ["README.md", "server/README.md", "handbook/README.md"]) {
		for (const [claim, number, noun] of readFileSync(join(repo, file), "utf8").matchAll(
			/\b(ten|eleven|twelve|thirteen|fourteen|fifteen) (skills|prompts|tools)\b/gi,
		)) {
			const actual = { skills: skills.length, prompts, tools }[noun!.toLowerCase()];
			expect(words.indexOf(number!.toLowerCase()) + 10, `${file} says "${claim}"`).toBe(actual);
		}
	}
});

test("the brief names every tool there is, for an agent whose client holds an older list", () => {
	const tools = Object.keys(JSON.parse(readFileSync(join(repo, "server/tests/golden/__snapshots__/tools.json"), "utf8")));
	expect([...TOOLS].sort()).toEqual(tools.sort());
});

test("a local run is given no binding that reaches the deployed library", () => {
	const local = localConfig(wrangler);
	expect(local).not.toHaveProperty("ai_search");
	expect(local).not.toHaveProperty("routes");
	expect(local).toMatchObject({ name: "hartlib", d1_databases: [{ binding: "DB" }] });
	expect(() => localConfig(wrangler.replace('"ai_search"', '"vectorize"'))).toThrow(/vectorize.*does not know/);
	expect(() => localConfig(wrangler.replace('"binding": "DB",', '"binding": "DB", "remote": true,'))).toThrow(/remote: true/);
});

test("the page stays light: what a reader downloads before it responds", () => {
	const built = join(repo, "server/public/assets");
	const size = (name: RegExp) =>
		readdirSync(built)
			.filter((file) => name.test(file))
			.reduce((total, file) => total + gzipSync(readFileSync(join(built, file))).length, 0);
	// Measured on 17 December 2026, when media came in: 86 KB and 7 KB. React is most of the first. Raise a limit only with a reason in the commit.
	expect(size(/^app-.*\.js$/)).toBeLessThan(90_000);
	expect(gzipSync(CSS).length).toBeLessThan(8_000);
});
