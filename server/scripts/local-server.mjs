// Boots the Worker with an empty library of its own in a temporary directory: fresh database, keys and secret, free
// ports, and no Cloudflare credentials. It never reads or writes the developer's .wrangler state or .dev files.
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { writeLocalConfig } from "./local-config.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules/.bin/wrangler");
const run = promisify(execFile);
const START_LIMIT_MS = 60_000;

const freePort = () =>
	new Promise((resolve, reject) => {
		const server = createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const { port } = server.address();
			server.close(() => resolve(port));
		});
	});

/** An environment in which Wrangler finds no login, and writes nothing outside dir. */
export const isolatedEnv = (dir) => ({
	...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLOUDFLARE_|CF_|WRANGLER_)/.test(name))),
	CI: "1",
	XDG_CONFIG_HOME: join(dir, "config"),
	WRANGLER_LOG_PATH: join(dir, "logs"),
	WRANGLER_REGISTRY_PATH: join(dir, "registry"),
	WRANGLER_SEND_METRICS: "false",
});

export async function startLocal() {
	for (const built of ["src/handbook.gen.ts", "src/reader/assets.gen.ts"]) {
		if (!existsSync(join(root, built))) throw new Error(`${built} is missing. Run: pnpm bundle`);
	}
	const dir = mkdtempSync(join(tmpdir(), "hartlib-local-"));
	const state = join(dir, "state");
	const keysFile = join(dir, "keys.json");
	const env = isolatedEnv(dir);
	let child;
	const stop = async () => {
		if (child && child.exitCode === null && child.signalCode === null) {
			const gone = new Promise((resolve) => child.once("exit", resolve));
			child.kill("SIGTERM");
			const force = setTimeout(() => child.kill("SIGKILL"), 5000);
			await gone;
			clearTimeout(force);
		}
		rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	};

	try {
		const config = writeLocalConfig();
		const port = await freePort();
		const inspector = await freePort();
		const origin = `http://localhost:${port}`;
		const secrets = join(dir, "secrets.env");
		writeFileSync(secrets, `SESSION_SECRET=${randomBytes(32).toString("hex")}\n`, { mode: 0o600 });

		await run(wrangler, ["d1", "migrations", "apply", "hartlib", "--local", "--config", config, "--persist-to", state], { cwd: root, env });
		await run(process.execPath, [join(root, "scripts/lanes.mjs"), "--local", "--persist-to", state, "--keys-file", keysFile], { cwd: root, env });

		let log = "";
		child = spawn(
			wrangler,
			[
				"dev",
				"--config",
				config,
				"--env-file",
				secrets,
				"--persist-to",
				state,
				"--port",
				String(port),
				"--inspector-port",
				String(inspector),
				"--var",
				`ORIGIN:${origin}`,
			],
			{ cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
		);
		for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (log += chunk));
		const deadline = Date.now() + START_LIMIT_MS;
		for (;;) {
			if (child.exitCode !== null) throw new Error(`wrangler dev exited with ${child.exitCode}:\n${log}`);
			const up = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(2000) }).then(
				(r) => r.ok,
				() => false,
			);
			if (up) break;
			if (Date.now() > deadline) throw new Error(`the Worker did not answer within ${START_LIMIT_MS / 1000} s:\n${log}`);
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		return { origin, keysFile, state, keys: JSON.parse(readFileSync(keysFile, "utf8")), log: () => log, stop };
	} catch (error) {
		await stop();
		throw error;
	}
}
