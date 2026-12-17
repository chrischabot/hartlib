// Read-only replay of a chapter and its first eight cited facts on frozen reviewed editions.
// Run against the original service with "legacy", and the candidate with "packet".
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const mode = process.argv[2];
assert(["legacy", "packet"].includes(mode), "use legacy or packet");
const key = JSON.parse(readFileSync(join(homedir(), ".config/hartlib/keys.json"), "utf8")).codex;
const cases = [
	["Memory", "B0088", 42, "Writing and storing persistent memory"],
	["Connectors", "B0094", 25, "Governing permissions, approvals, and runtime policy"],
	["Files", "B0091", 30, "Generating images, video and audio"],
];
const origin = process.env.HARTLIB_ORIGIN ?? "https://hartlib.example.com";
let calls = 0;
async function read(args) {
	const response = await fetch(`${origin}/mcp`, {
		method: "POST",
		headers: {
			authorization: `Bearer ${key}`,
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": "2025-06-18",
		},
		body: JSON.stringify({ jsonrpc: "2.0", id: ++calls, method: "tools/call", params: { name: "read", arguments: args } }),
	});
	assert(response.ok, `HTTP ${response.status}`);
	const raw = await response.text();
	const reply = raw.startsWith("{")
		? JSON.parse(raw)
		: raw
				.split("\n")
				.filter((line) => line.startsWith("data:"))
				.map((line) => JSON.parse(line.slice(5)))
				.find((m) => m.id === calls);
	assert(reply.result && !reply.result.isError, "read failed");
	return reply.result.content.map((c) => c.text).join("\n");
}
for (let round = 0; round < 3; round++) {
	for (let i = 0; i < cases.length; i++) {
		const [area, id, edition, chapter] = cases[(i + round) % cases.length];
		const start = performance.now(),
			firstCall = calls;
		const response = await read({ id, edition, chapter, ...(mode === "packet" && { evidence: true }) });
		const heading = `\n## ${chapter}\n`;
		assert(response.includes(heading));
		const body = response
			.split(heading)
			.at(-1)
			.split("\n\nCited facts and evidence in passage order:")[0]
			.split("\n\nNotes left on")[0]
			.split("\n\nNOTICE:")[0]
			.trim();
		const ids = [...new Set([...body.matchAll(/\[\^(F\d+)\]/g)].map((m) => m[1]))].slice(0, 8);
		assert.equal(ids.length, 8);
		let bytes = Buffer.byteLength(response);
		const claims = [];
		for (const fact of ids) {
			const detail = mode === "packet" ? response : await read({ id: fact });
			const factMatch = detail.match(new RegExp(`^${fact} \\[.+?\\]\\n([^\\n]+)`, "m"));
			assert(factMatch, `missing ${fact}`);
			claims.push([fact, factMatch[1]]);
			if (mode === "legacy") bytes += Buffer.byteLength(detail);
		}
		const digest = createHash("sha256")
			.update(JSON.stringify([body, claims]))
			.digest("hex")
			.slice(0, 16);
		console.log(JSON.stringify({ area, mode, round: round + 1, calls: calls - firstCall, ms: Math.round(performance.now() - start), bytes, digest }));
	}
}
