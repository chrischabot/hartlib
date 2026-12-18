// Puts the committed version live, in the one order that is safe: every check, a point to go back to, the database's new
// migrations, the Worker straight after them, and then the questions only the deployed library can answer.
//   node scripts/release.mjs [--checked]     --checked: sh scripts/ready.sh has just passed on this commit
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { configFile, origin } from "./deployment.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules/.bin/wrangler");
const stop = (why) => {
	console.error(`\n${why}`);
	process.exit(1);
};

/** Runs a step in view. What it printed is returned when it is to be read here instead. */
function run(command, args, { quiet = false, cwd = root } = {}) {
	const done = spawnSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", quiet ? "pipe" : "inherit", "inherit"], env: { ...process.env, CI: "1" } });
	return { ok: done.status === 0, said: done.stdout ?? "" };
}
const step = (name) => console.log(`\n==> ${name}`);

if (new URL(origin).hostname.endsWith("example.com"))
	stop("Say where your library is: copy wrangler.jsonc to wrangler.private.jsonc, and put your own ids and ORIGIN there.");
if (run("git", ["status", "--porcelain"], { quiet: true }).said.trim())
	stop("There are changes that are not committed. What is live should be a commit: commit them first.");

if (!process.argv.includes("--checked")) {
	step("Every check");
	if (!run("sh", ["scripts/ready.sh"], { cwd: join(root, "..") }).ok) stop("A check failed, so nothing was released.");
}

step("A point to go back to");
const bookmark = run(wrangler, ["d1", "time-travel", "info", "hartlib", "--config", configFile, "--json"], { quiet: true }).said.match(
	/[0-9a-f]{8}-[0-9a-f-]{20,}/,
)?.[0];
if (!bookmark) stop("The database gave no point to go back to, so nothing was released. Is Wrangler signed in? (wrangler whoami)");
const back = [
	"To go back:",
	`  the Worker:    node_modules/.bin/wrangler rollback --config ${configFile}`,
	`  the database:  node_modules/.bin/wrangler d1 time-travel restore hartlib --bookmark ${bookmark} --config ${configFile}`,
	"  (the second loses whatever was filed since; the last version of the Worker works with a newer database, so try the first alone)",
].join("\n");
console.log(bookmark);

step("The database's migrations");
if (!run(wrangler, ["d1", "migrations", "apply", "hartlib", "--remote", "--config", configFile]).ok)
	stop(`A migration failed, and the Worker was left as it was.\n${back}`);

step("The Worker");
if (!run("node", ["scripts/bundle-handbook.mjs"]).ok || !run("node", ["scripts/build-web.mjs"]).ok || !run(wrangler, ["deploy", "--config", configFile]).ok)
	stop(`The Worker was not deployed. Run this again.\n${back}`);

step(`What only ${origin} can answer`);
const sound = ["check-live.mjs", "check.mjs"].map((script) => run("node", [`scripts/${script}`]).ok);
if (sound.includes(false)) stop(`The new version is live, and something above is not as it should be.\n${back}`);
console.log(`\nReleased to ${origin}.`);
