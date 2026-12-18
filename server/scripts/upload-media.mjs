// Adds files, or whole folders of them, to the library's media. A file it already holds keeps the id it has, so the same
// folder can be sent again after files are added to it. The folders inside a folder become tags.
//   node scripts/upload-media.mjs PATH... [--collection NAME] [--tags a,b] [--book B0001 --chapter HEADING]
//                                 [--manifest FILE.json] [--out IDS.json]
//                                 [--dry-run] [--lane owner] [--origin https://hartlib.example.com] [--keys-file PATH]
// A manifest says what is known of each file, so that nothing has to be described afterwards. It is a list:
//   [{"path": "art/oven.png", "title": "Bread oven", "describe": "...", "tags": ["oven"], "collection": "...",
//     "book": "B0001", "chapter": "Kitchen", "caption": "..."}]     (only path is needed; it is read from the manifest's folder)
// --out writes each file's id. Given again, what it says has arrived unchanged is not sent a second time.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, openAsBlob, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { client } from "./client.mjs";
import { origin as deployed } from "./deployment.mjs";

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		collection: { type: "string" },
		tags: { type: "string", default: "" },
		book: { type: "string" },
		chapter: { type: "string" },
		manifest: { type: "string" },
		out: { type: "string" },
		"dry-run": { type: "boolean", default: false },
		lane: { type: "string", default: "owner" },
		origin: { type: "string", default: deployed },
		"keys-file": { type: "string", default: join(homedir(), ".config", "hartlib", "keys.json") },
	},
});
if (!positionals.length && !values.manifest) {
	console.error("Name the files or folders to add, or a --manifest. The top of scripts/upload-media.mjs shows the options.");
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
const listed = values.manifest
	? JSON.parse(readFileSync(values.manifest, "utf8")).map((entry) => ({
			...entry,
			path: resolve(dirname(values.manifest), entry.path),
			tags: typeof entry.tags === "string" ? entry.tags.split(",") : (entry.tags ?? []),
		}))
	: [];
const queue = [...listed, ...positionals.flatMap((path) => [...files(path)]).sort((a, b) => a.path.localeCompare(b.path, "en", { numeric: true }))];
const missing = queue.filter((file) => !existsSync(file.path));
if (missing.length) {
	console.error(`These files are not there, so nothing was sent:\n${missing.map((file) => `  ${file.path}`).join("\n")}`);
	process.exit(2);
}

const common = values.tags.split(",").filter(Boolean);
if (values["dry-run"]) {
	for (const file of queue) console.log(`${file.path}${file.tags.length ? `  [${file.tags.join(", ")}]` : ""}${file.title ? `  "${file.title}"` : ""}`);
	console.log(`${queue.length} files would be sent to ${values.origin}`);
	process.exit(0);
}

const keys = JSON.parse(readFileSync(values["keys-file"], "utf8"));
const { call } = client(values.origin, keys);
const counts = { added: 0, held: 0, skipped: 0, failed: 0 };
const results = new Map((values.out && existsSync(values.out) ? JSON.parse(readFileSync(values.out, "utf8")) : []).map((entry) => [entry.path, entry]));
const record = (entry) => {
	results.set(entry.path, entry);
	if (values.out) writeFileSync(values.out, `${JSON.stringify([...results.values()], null, "\t")}\n`);
};

/** Sends a file, and again after a fault of the library's or the network's: the library never doubles one. */
async function put(address, path) {
	for (let attempt = 1; ; attempt++) {
		const answer = await fetch(address, { method: "PUT", headers: { Authorization: `Bearer ${keys[values.lane]}` }, body: await openAsBlob(path) }).catch(
			(error) => error,
		);
		const arrived = answer instanceof Response;
		if (arrived && (answer.status < 500 || attempt === 6)) return answer;
		if (attempt === 6) throw answer;
		await new Promise((done) => setTimeout(done, attempt * 2000));
	}
}

async function fingerprint(path) {
	const hash = createHash("sha256");
	for await (const piece of createReadStream(path)) hash.update(piece);
	return hash.digest("hex");
}

/** As much as fits in an address. A longer description follows the file. */
const LONGEST = 6000;

async function send(file) {
	const { path, tags, describe = "" } = file;
	const long = encodeURIComponent(describe).length > LONGEST;
	const about = {
		name: basename(path),
		title: file.title,
		describe: long ? undefined : describe,
		collection: file.collection ?? values.collection,
		tags: [...new Set([...common, ...tags])].join(","),
		book: file.book ?? values.book,
		chapter: file.chapter ?? values.chapter,
		caption: file.caption,
	};
	const query = new URLSearchParams(Object.entries(about).filter(([, value]) => value));
	try {
		const own = await fingerprint(path);
		const sent = createHash("sha256").update(`${query}\n${describe}`).digest("hex");
		const before = results.get(path);
		if (before?.id && before.sha256 === own && before.sent === sent) return void counts.skipped++;
		const response = await put(`${values.origin}/media?${query}`, path);
		if (!response.ok) throw new Error((await response.text()).trim());
		const { id, said, held, sha256 } = await response.json();
		if (sha256 !== own) throw new Error(`${id} is not the same as the file sent. Send it again`);
		if (long) {
			const told = await call(values.lane, "media", { action: "update", id, describe });
			if (told.refused) throw new Error(`${id} was kept without its description: ${told.text}`);
		}
		counts[held ? "held" : "added"]++;
		console.log(said);
		record({ path, id, sha256, sent });
	} catch (error) {
		counts.failed++;
		console.error(`${path}: ${error.message}`);
		record({ path, error: error.message });
	}
}
// Files put on a page stand there in the order they arrive, so those go one at a time.
const lanes = values.book || queue.some((file) => file.book) ? 1 : 4;
await Promise.all(
	Array.from({ length: lanes }, async () => {
		for (let file = queue.shift(); file; file = queue.shift()) await send(file);
	}),
);
console.log(
	`${counts.added} added, ${counts.held} already held, ${counts.skipped} already sent, ${counts.failed} failed${values.out ? `. Their ids are in ${values.out}` : ""}`,
);
process.exitCode = counts.failed ? 1 : 0;
