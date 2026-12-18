// Which deployed library the scripts speak to: the one in wrangler.private.jsonc, which Git ignores, when there is one.
// HARTLIB_ORIGIN and a script's own --origin name another.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const own = join(root, "wrangler.private.jsonc");

/** Wrangler's settings, from a file that may hold comments. */
export function settings(text, name = "wrangler.jsonc") {
	const { config, error } = ts.parseConfigFileTextToJson(name, text);
	if (error) throw new Error(`${name}: ${ts.flattenDiagnosticMessageText(error.messageText, "\n")}`);
	return config;
}

export const configFile = existsSync(own) ? own : join(root, "wrangler.jsonc");
export const origin = process.env.HARTLIB_ORIGIN || settings(readFileSync(configFile, "utf8"), basename(configFile)).vars.ORIGIN;
