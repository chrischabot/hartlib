// Makes the empty library that each test file copies, and the configuration its modules run under.
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { TestProject } from "vitest/node";
import { localConfig } from "../../scripts/local-config.mjs";
import { isolatedEnv } from "../../scripts/local-server.mjs";

declare module "vitest" {
	interface ProvidedContext {
		emptyLibrary: string;
		moduleConfig: string;
	}
}

const server = join(import.meta.dirname, "../..");

export default async function setup(project: TestProject): Promise<() => void> {
	const dir = mkdtempSync(join(tmpdir(), "hartlib-modules-"));
	const env = isolatedEnv(dir);
	Object.assign(process.env, env);
	// The modules run in Node, so the Worker's own class and its static files have no place here.
	const {
		durable_objects: _class,
		migrations: _of,
		assets: _files,
		main: _entry,
		...config
	} = localConfig(readFileSync(join(server, "wrangler.jsonc"), "utf8"));
	for (const database of config.d1_databases) database.migrations_dir = join(server, "migrations");
	const file = join(dir, "wrangler.json");
	writeFileSync(file, JSON.stringify(config));
	const state = join(dir, "state");
	await promisify(execFile)(
		join(server, "node_modules/.bin/wrangler"),
		["d1", "migrations", "apply", "hartlib", "--local", "--config", file, "--persist-to", state],
		{
			cwd: server,
			env: { ...process.env, ...env },
		},
	);
	project.provide("emptyLibrary", state);
	project.provide("moduleConfig", file);
	return () => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
