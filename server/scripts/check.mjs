// Checks the catalogue against itself: quotations in their stored copies, verdicts, footnotes.
// A quotation found sound before is passed over while its evidence is the same. --full looks at every one again.
//   node scripts/check.mjs [--full] [--origin https://hartlib.example.com] [--keys-file PATH]
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { origin as deployed } from "./deployment.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const origin = flag("--origin", deployed);
const local = /localhost|127\.0\.0\.1/.test(origin);
const key = JSON.parse(
	readFileSync(flag("--keys-file", local ? join(here, ".dev.keys.json") : join(homedir(), ".config", "hartlib", "keys.json")), "utf8"),
).owner;

let after = "";
let checked = 0;
let read = 0;
const problems = [];
while (after !== null) {
	const response = await fetch(`${origin}/admin/check?after=${after}&count=150${args.includes("--full") ? "&full=1" : ""}`, {
		headers: { Authorization: `Bearer ${key}` },
	});
	if (!response.ok) throw new Error(`HTTP ${response.status} ${await response.text()}`);
	const page = await response.json();
	checked += page.checked;
	read += page.read;
	problems.push(...page.problems);
	after = page.next;
}
for (const problem of problems) console.log(`problem: ${problem}`);
console.log(`${checked} facts checked, against ${read} readings of a stored copy, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
