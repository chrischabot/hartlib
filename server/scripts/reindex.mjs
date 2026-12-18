// Rebuilds the semantic index from the catalogue, and takes out what is gone from it: retired facts, folded books, purged
// sources. Safe to run again: an item with the same name is replaced.
//   node scripts/reindex.mjs [--origin https://hartlib.example.com] [--kinds book,fact,source,media,gone] [--after F0400]
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { origin as deployed } from "./deployment.mjs";

const args = process.argv.slice(2);
/** How many records one request takes on. A book is an item for each of its chapters. */
const SLICE = { book: 4, source: 8, media: 8 };
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const origin = flag("--origin", deployed);
const key = JSON.parse(readFileSync(flag("--keys-file", join(homedir(), ".config", "hartlib", "keys.json")), "utf8")).owner;

for (const kind of flag("--kinds", "book,fact,source,media,gone").split(",")) {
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
	console.log(`${kind}: ${total} ${kind === "gone" ? "removed" : "indexed"}`);
}
