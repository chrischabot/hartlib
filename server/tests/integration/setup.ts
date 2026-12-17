import type { TestProject } from "vitest/node";
import { startLocal } from "../../scripts/local-server.mjs";

declare module "vitest" {
	interface ProvidedContext {
		origin: string;
		keysFile: string;
		keys: Record<string, string>;
	}
}

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
	const local = await startLocal();
	project.provide("origin", local.origin);
	project.provide("keysFile", local.keysFile);
	project.provide("keys", local.keys);
	return local.stop;
}
