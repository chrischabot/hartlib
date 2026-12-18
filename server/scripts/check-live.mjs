// Asks the deployed library what no local test can: that it answers, refuses strangers, searches by meaning and is quick.
// It only reads. Run it after a deploy, with check.mjs, which checks the catalogue itself.
//   node scripts/check-live.mjs [--origin https://hartlib.example.com] [--keys-file PATH]
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { client } from "./client.mjs";
import { origin as deployed } from "./deployment.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const origin = flag("--origin", deployed);
const { rpc, call } = client(origin, JSON.parse(readFileSync(flag("--keys-file", join(homedir(), ".config/hartlib/keys.json")), "utf8")));

// On 13 December 2026 a chapter with its evidence took 157 ms at the median and 479 ms at the slowest.
const MEDIAN_LIMIT_MS = 500;
const SLOWEST_LIMIT_MS = 2000;
// Without the index's reranker, on 18 December 2026, a search took about a second.
const SEARCH_LIMIT_MS = 2500;

let failed = 0;
const check = (name, ok, detail = "") => {
	console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
	if (!ok) failed++;
};
const get = (path) => fetch(`${origin}${path}`, { redirect: "manual" });

check("it answers", (await get("/health")).ok);
check("a stranger is refused", (await rpc(null, "tools/list", {})).status === 401 && (await get("/api/shelves")).status === 401);

// "How does an AI assistant remember earlier conversations?" The full-text index cannot match this against English,
// so an English book or fact among the results was found by its meaning.
const question = "人工智能助手如何记住之前的对话";
const found = (await call("codex", "search", { query: question, kinds: ["book", "fact"], limit: 5 })).text;
const hit = found.split("\n").find((line) => /^[BF]\d{4,} {2}/.test(line));
check("search finds by meaning", Boolean(hit) && !found.includes("Partial search"), (hit ?? found.split("\n")[0]).slice(0, 130));

const timed = async (work) => {
	const start = performance.now();
	await work();
	return Math.round(performance.now() - start);
};
const searches = [];
for (const query of ["agent memory", "permission prompts for browser agents", question]) searches.push(await timed(() => call("codex", "search", { query })));
check("a search answers in good time", Math.max(...searches) <= SEARCH_LIMIT_MS, `${searches.join(", ")} ms`);

const listed = (await rpc("codex", "tools/list", {})).result?.tools?.map((tool) => tool.name) ?? [];
const told = (await call("companion", "brief")).text.match(/^TOOLS: ([^.]+)\./m)?.[1].split(", ") ?? [];
check("the brief names the tools there are", listed.length > 0 && listed.every((name) => told.includes(name)), `${listed.length} tools`);

const books = (await call("codex", "read", { list: "books" })).text.match(/^B\d{4,}/gm) ?? [];
const times = [];
for (const id of books.slice(0, 10)) {
	times.push(await timed(() => call("codex", "read", { id, chapter: "Abstract", evidence: true })));
}
times.sort((a, b) => a - b);
const median = times[Math.floor(times.length / 2)];
check(
	"a chapter and its evidence arrive quickly",
	times.length > 0 && median <= MEDIAN_LIMIT_MS && times.at(-1) <= SLOWEST_LIMIT_MS,
	`median ${median} ms, slowest ${times.at(-1)} ms`,
);

const google = (await get("/auth/google")).headers.get("location") ?? "";
if (google.startsWith("https://accounts.google.com/")) {
	const page = await fetch(google);
	check("Google accepts this application and its return address", page.ok && !/redirect_uri_mismatch|invalid_client/.test(`${page.url}${await page.text()}`));
} else console.log("note Google sign-in is off: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set on this deployment");

process.exit(failed ? 1 : 0);
