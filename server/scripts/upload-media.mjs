// Adds files, or whole folders of them, to the library's media. A file it already holds keeps the id it has, so the same
// folder can be sent again after files are added to it. The folders inside a folder become tags.
//   node scripts/upload-media.mjs PATH... [--collection NAME] [--tags a,b] [--book B0001 --chapter HEADING]
//                                 [--dry-run] [--lane owner] [--origin https://hartlib.example.com] [--keys-file PATH]
import { openAsBlob, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative, sep } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		collection: { type: "string" },
		tags: { type: "string", default: "" },
		book: { type: "string" },
		chapter: { type: "string" },
		"dry-run": { type: "boolean", default: false },
		lane: { type: "string", default: "owner" },
		origin: { type: "string", default: process.env.HARTLIB_ORIGIN ?? "https://hartlib.example.com" },
		"keys-file": { type: "string", default: join(homedir(), ".config", "hartlib", "keys.json") },
	},
});
if (!positionals.length) {
	console.error("Name the files or folders to add. The top of scripts/upload-media.mjs shows the options.");
	process.exit(2);
}

/** Every file under a path, with the folders between them as tags. What the system hides is left out. */
function* files(path) {
	if (!statSync(path).isDirectory()) return yield { path, tags: [] };
	const names = readdirSync(path, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
	for (const entry of names) {
		const full = join(entry.parentPath, entry.name);
		const inside = relative(path, full).split(sep);
		if (!inside.some((part) => part.startsWith("."))) yield { path: full, tags: inside.slice(0, -1) };
	}
}
const queue = positionals.flatMap((path) => [...files(path)]).sort((a, b) => a.path.localeCompare(b.path, "en", { numeric: true }));

const common = values.tags.split(",").filter(Boolean);
if (values["dry-run"]) {
	for (const file of queue) console.log(`${file.path}${file.tags.length ? `  [${file.tags.join(", ")}]` : ""}`);
	console.log(`${queue.length} files would be sent to ${values.origin}`);
	process.exit(0);
}

const key = JSON.parse(readFileSync(values["keys-file"], "utf8"))[values.lane];
const counts = { added: 0, held: 0, failed: 0 };
/** Sends a file, and again after a fault of the library's or the network's: the library never doubles one. */
async function put(address, path) {
	for (let attempt = 1; ; attempt++) {
		const answer = await fetch(address, { method: "PUT", headers: { Authorization: `Bearer ${key}` }, body: await openAsBlob(path) }).catch((error) => error);
		const arrived = answer instanceof Response;
		if (arrived && (answer.status < 500 || attempt === 6)) return answer;
		if (attempt === 6) throw answer;
		await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
	}
}

async function send({ path, tags }) {
	const about = { name: basename(path), collection: values.collection, tags: [...common, ...tags].join(","), book: values.book, chapter: values.chapter };
	const query = new URLSearchParams(Object.entries(about).filter(([, value]) => value));
	try {
		const response = await put(`${values.origin}/media?${query}`, path);
		if (!response.ok) throw new Error((await response.text()).trim());
		const { said, held } = await response.json();
		counts[held ? "held" : "added"]++;
		console.log(said);
	} catch (error) {
		counts.failed++;
		console.error(`${path}: ${error.message}`);
	}
}
await Promise.all(
	Array.from({ length: 4 }, async () => {
		for (let file = queue.shift(); file; file = queue.shift()) await send(file);
	}),
);
console.log(`${counts.added} added, ${counts.held} already held, ${counts.failed} failed`);
process.exitCode = counts.failed ? 1 : 0;
