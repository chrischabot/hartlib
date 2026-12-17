// Writes wrangler.local.json: wrangler.jsonc without what only the deployed Worker may use. Wrangler has no local
// form of an AI Search index, so with that binding a local run reads and writes the deployed library's index.
//   node scripts/local-config.mjs
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Bindings Wrangler serves from this machine. Any other is refused, so a new one is thought about before it is used. */
const LOCAL = new Set(["durable_objects", "d1_databases", "r2_buckets", "kv_namespaces", "images", "assets", "vars"]);
const DEPLOYED_ONLY = ["ai_search", "routes"];
const SETTINGS = new Set([
	"$schema",
	"name",
	"main",
	"compatibility_date",
	"compatibility_flags",
	"workers_dev",
	"preview_urls",
	"migrations",
	"observability",
	"triggers",
]);

export function localConfig(text) {
	const { config, error } = ts.parseConfigFileTextToJson("wrangler.jsonc", text);
	if (error) throw new Error(`wrangler.jsonc: ${ts.flattenDiagnosticMessageText(error.messageText, "\n")}`);
	for (const key of DEPLOYED_ONLY) delete config[key];
	for (const [key, value] of Object.entries(config)) {
		if (!LOCAL.has(key) && !SETTINGS.has(key)) {
			throw new Error(
				`wrangler.jsonc has "${key}", which scripts/local-config.mjs does not know. A local run must not reach deployed resources: add it to LOCAL if Wrangler simulates it, or to DEPLOYED_ONLY if not.`,
			);
		}
		if (JSON.stringify(value).includes('"remote":true'))
			throw new Error(`wrangler.jsonc sets remote: true under "${key}". A local run must not reach deployed resources: remove it.`);
	}
	return config;
}

export function writeLocalConfig() {
	const file = join(root, "wrangler.local.json");
	writeFileSync(file, `${JSON.stringify(localConfig(readFileSync(join(root, "wrangler.jsonc"), "utf8")), null, 2)}\n`);
	return file;
}

if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(`wrote ${writeLocalConfig()}`);
