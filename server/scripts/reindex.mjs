// Rebuilds the semantic index from the catalogue, and takes out what does not belong in it: retired facts,
// folded books, and sources, which are found by their words alone. Safe to run again: an item with the same name is replaced.
//   node scripts/reindex.mjs [--origin https://hartlib.example.com] [--kinds book,fact,media,source,gone] [--after F0400]
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { origin as deployed } from "./deployment.mjs";

const args = process.argv.slice(2);
/** How many records one request takes on. A book is an item for each of its chapters. */
const SLICE = { book: 4, source: 40, media: 8 };
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const origin = flag("--origin", deployed);
const key = JSON.parse(readFileSync(flag("--keys-file", join(homedir(), ".config", "hartlib", "keys.json")), "utf8")).owner;

for (const kind of flag("--kinds", "book,fact,media,source,gone").split(",")) {
	let after = flag("--after", "");
	let total = 0;
	while (after !== null) {
		const response = await fetch(`${origin}/admin/reindex?kind=${kind}&after=${after}&count=${SLICE[kind] ?? 20}`, {
			method: "POST",
			headers: { Authorization: `Bearer ${key}` },
		});
		if (!response.ok) throw new Error(`HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
		const page = await response.json();
		total += page.indexed;
		if (page.error) console.log(`${kind}: ${page.error}`);
		after = page.next;
	}
	console.log(`${kind}: ${total} ${["gone", "source"].includes(kind) ? "removed" : "indexed"}`);
}
