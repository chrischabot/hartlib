// Brings the folder library (../library, written with handbook/trial/hartlib.py) into the catalogue.
// Every record replaces the one with its id, so the import can be run again after an interruption.
//
//   node scripts/import-library.mjs [--origin https://hartlib.example.com] [--keys-file PATH] [--library ../library]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { origin as deployed } from "./deployment.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const origin = flag("--origin", deployed);
const local = /localhost|127\.0\.0\.1/.test(origin);
const keysFile = flag("--keys-file", local ? join(here, ".dev.keys.json") : join(homedir(), ".config", "hartlib", "keys.json"));
const library = flag("--library", join(here, "..", "library"));
const key = JSON.parse(readFileSync(keysFile, "utf8")).owner;

const jsonl = (name) =>
	existsSync(join(library, name))
		? readFileSync(join(library, name), "utf8")
				.split("\n")
				.filter(Boolean)
				.map((l) => JSON.parse(l))
		: [];
const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

async function send(path, init) {
	for (let attempt = 1; ; attempt++) {
		const response = await fetch(`${origin}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, ...init.headers } });
		if (response.ok) return response;
		const detail = (await response.text()).slice(0, 300);
		if (attempt >= 4 || response.status < 500) throw new Error(`${path}: HTTP ${response.status} ${detail}`);
		await new Promise((r) => setTimeout(r, attempt * 1500));
	}
}
const post = async (body) =>
	(await send("/admin/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();

/** Groups that stay under a size, so one long page does not make a request too large. */
function* groups(items, count, weigh = () => 1, limit = Infinity) {
	let group = [];
	let weight = 0;
	for (const item of items) {
		const w = weigh(item);
		if (group.length && (group.length >= count || weight + w > limit)) {
			yield group;
			group = [];
			weight = 0;
		}
		group.push(item);
		weight += w;
	}
	if (group.length) yield group;
}

const totals = {};
const add = (done) => {
	for (const [k, v] of Object.entries(done)) totals[k] = (totals[k] ?? 0) + v;
};

// Sources: the text, and the image where there is one.
const files = readdirSync(join(library, "sources"));
const sources = jsonl("sources.jsonl").map((row) => {
	const image = files.find((f) => f.startsWith(`${row.id}.`) && TYPES[extname(f).toLowerCase()]);
	return { row, text: readFileSync(join(library, "sources", `${row.id}.txt`), "utf8"), image };
});
for (const source of sources.filter((s) => s.image)) {
	const ext = extname(source.image).toLowerCase();
	source.blob_key = `sources/${source.row.id}${ext === ".jpeg" ? ".jpg" : ext}`;
	await send(`/admin/blob/${source.blob_key}`, {
		method: "PUT",
		headers: { "Content-Type": TYPES[ext] },
		body: readFileSync(join(library, "sources", source.image)),
	});
}
for (const group of groups(sources, 6, (s) => s.text.length, 1_500_000)) {
	add(await post({ sources: group.map(({ row, text, blob_key }) => ({ row, text, blob_key })) }));
	process.stdout.write(`\rsources ${totals.sources}/${sources.length}`);
}
console.log();

const facts = jsonl("facts.jsonl");
for (const group of groups(facts, 12)) {
	add(await post({ facts: group }));
	process.stdout.write(`\rfacts ${totals.facts}/${facts.length}`);
}
console.log();

// Books, with their earlier editions where the folder kept them.
const editionFiles = existsSync(join(library, "books", ".editions")) ? readdirSync(join(library, "books", ".editions")) : [];
const inquiryOf = {};
for (const file of readdirSync(join(library, "inquiries"))) {
	const inquiry = JSON.parse(readFileSync(join(library, "inquiries", file), "utf8"));
	inquiryOf[inquiry.id] = inquiry;
}
const books = jsonl("books.jsonl");
for (const row of books) {
	const text = readFileSync(join(library, "books", row.file), "utf8");
	const editions = editionFiles
		.map((f) => ({ f, m: f.match(/^(B\d+)-edition-(\d+)\.md$/) }))
		.filter(({ m }) => m && m[1] === row.id && Number(m[2]) !== row.edition)
		.map(({ f, m }) => ({ edition: Number(m[2]), text: readFileSync(join(library, "books", ".editions", f), "utf8") }));
	// The folder did not record which inquiry a book belongs to; its title or text names it.
	const named = `${row.title} ${text.slice(0, 1500)}`.match(/\bI\d{4}\b/)?.[0];
	if (named && inquiryOf[named] && !row.inquiry) row.inquiry = named;
	add(await post({ books: [{ row, text, editions: [] }] }));
	for (const group of groups(editions, 4, (e) => e.text.length, 1_200_000)) await post({ books: [{ row, text, editions: group }] });
	process.stdout.write(`\rbooks ${totals.books}/${books.length}`);
}
console.log();

add(await post({ inquiries: Object.values(inquiryOf) }));
const requests = jsonl("requests.jsonl");
for (const group of groups(requests, 20)) add(await post({ requests: group }));
const notes = jsonl("notes.jsonl");
for (const group of groups(notes, 30)) add(await post({ notes: group }));
const events = jsonl("log.jsonl").map((event, n) => ({ ...event, n }));
for (const group of groups(events, 18)) add(await post({ events: group }));

const highest = (records) => Math.max(0, ...records.map((r) => Number(String(r.id).slice(1))));
await post({
	counters: {
		S: highest(sources.map((s) => s.row)),
		F: highest(facts),
		B: highest(books),
		I: highest(Object.values(inquiryOf)),
		R: highest(requests),
		N: highest(notes),
	},
});
console.log(
	Object.entries(totals)
		.map(([k, v]) => `${v} ${k}`)
		.join(", "),
);
