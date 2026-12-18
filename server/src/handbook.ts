// The handbook as it is served: by name through guide, and as MCP prompts and resources.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { type Lane, refuse } from "./core";
import { HANDBOOK } from "./handbook.gen";

export function guide(name?: string): string {
	if (!name) {
		const skills = Object.keys(HANDBOOK)
			.filter((k) => k.endsWith("/SKILL.md"))
			.map((k) => k.split("/")[1]!);
		const references = Object.keys(HANDBOOK)
			.filter((k) => k.includes("/references/"))
			.map((k) => k.replace(/^skills\//, ""));
		const prompts = Object.keys(HANDBOOK)
			.filter((k) => k.startsWith("prompts/"))
			.map((k) => k.slice(8, -3));
		return [
			"The handbook. Ask for any of these by name with guide.",
			"",
			"Skills:",
			...skills.map((s) => `  ${s}`),
			"",
			"References:",
			...references.map((r) => `  ${r}`),
			"",
			"Prompts (also offered as MCP prompts):",
			`  ${prompts.join(", ")}`,
			"",
			"Also: brief, rules, instructions.",
		].join("\n");
	}
	const wanted = name.replace(/^\/+/, "").replace(/^skills\//, "");
	const candidates = [
		`${wanted}.md`,
		wanted,
		`skills/${wanted}/SKILL.md`,
		`skills/${wanted}`,
		`skills/${wanted}.md`,
		`skills/hartlib-${wanted}/SKILL.md`,
		`prompts/${wanted}.md`,
	];
	for (const key of candidates) if (HANDBOOK[key] !== undefined) return HANDBOOK[key]!;
	const suffix = Object.keys(HANDBOOK).filter((k) => k.endsWith(`/${wanted}`) || k.endsWith(`/${wanted}.md`));
	if (suffix.length === 1) return HANDBOOK[suffix[0]!]!;
	return refuse(`no handbook text named "${name}". Call guide with no name for the list; a reference is named like hartlib-research/references/library.md`);
}

/** What the handbook's texts say of themselves, taken out of them once and not for every call. */
const PROMPTS = Object.entries(HANDBOOK).flatMap(([path, raw]) => {
	const match = path.startsWith("prompts/") && raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
	if (!match) return [];
	const front = match[1]!;
	const args = [...front.matchAll(/^\s+- name:\s*(\S+)(?:\n\s+required:\s*(true|false))?/gm)].map((m) => ({ name: m[1]!, required: m[2] !== "false" }));
	const shape: Record<string, z.ZodType> = {};
	for (const arg of args) shape[arg.name] = arg.required ? z.string() : z.string().optional();
	return [
		{
			name: front.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? path.slice(8, -3),
			description: front.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? "",
			argsSchema: z.object(shape),
			body: match[2]!.trim(),
		},
	];
});

const RESOURCES = Object.entries(HANDBOOK)
	.filter(([path]) => !path.startsWith("prompts/"))
	.map(([path, text]) => {
		const name = path
			.replace(/^skills\//, "")
			.replace(/\/SKILL\.md$/, "")
			.replace(/\.md$/, "");
		return { path, text, name, description: text.match(/^description:\s*(.+)$/m)?.[1]?.slice(0, 300) ?? `Hartlib handbook: ${name}` };
	});

/** The handbook's prompts, offered as MCP prompts so a host can list them as commands. */
export function registerPrompts(server: McpServer): void {
	for (const { name, description, argsSchema, body } of PROMPTS) {
		server.registerPrompt(name, { title: name, description, argsSchema }, (values: Record<string, unknown>) => ({
			messages: [
				{
					role: "user" as const,
					content: {
						type: "text" as const,
						text: body.replace(/\{(\w+)\}/g, (whole, key: string) => (values[key] === undefined ? whole : String(values[key]))),
					},
				},
			],
		}));
	}
}

/** The handbook as resources, for hosts that let a person attach them. */
export function registerResources(server: McpServer, lane: Lane): void {
	for (const { path, text, name, description } of RESOURCES) {
		if (lane.scope === "reader" && path.includes("hartlib-prose")) continue;
		server.registerResource(name, `hartlib://handbook/${path}`, { title: name, description, mimeType: "text/markdown" }, (uri) => ({
			contents: [{ uri: uri.href, mimeType: "text/markdown", text }],
		}));
	}
}
