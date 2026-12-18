// Facts in bulk: filtered lists, and the comparison across products.
import { type Env, json, refuse } from "./core";
import type { FactRow } from "./facts";
import { today } from "./text";

interface ListFactsArgs {
	lane?: string;
	batch?: string;
	status?: string;
	returned?: boolean;
	book?: string;
	subject?: string;
	limit?: number;
	offset?: number;
}

export async function listFacts(env: Env, args: ListFactsArgs): Promise<string> {
	const where: string[] = [];
	const binds: unknown[] = [];
	if (args.lane) {
		where.push("lane = ?");
		binds.push(args.lane);
	}
	if (args.status) {
		where.push("status = ?");
		binds.push(args.status);
	}
	if (args.subject) {
		where.push("subject = ?");
		binds.push(args.subject);
	}
	if (args.batch) {
		where.push("batch = ?");
		binds.push(args.batch);
	}
	let cited: Set<string> | null = null;
	if (args.book) {
		// A book in parts cites what its parts cite.
		const texts = (
			await env.DB.prepare("SELECT t.text FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition WHERE b.id = ? OR b.part_of = ?")
				.bind(args.book, args.book)
				.all<{ text: string }>()
		).results;
		if (!texts.length) return refuse(`no book ${args.book}`);
		cited = new Set(texts.flatMap((t) => [...t.text.matchAll(/\[\^(F\d{4,})\]/g)].map((m) => m[1]!)));
	}
	if (cited) {
		where.push("id IN (SELECT value FROM json_each(?))");
		binds.push(JSON.stringify([...cited]));
	}
	if (args.returned)
		where.push(
			"status != 'retired' AND EXISTS (SELECT 1 FROM json_each(facts.data,'$.verdicts') v WHERE json_extract(v.value,'$.verdict') NOT IN ('supported','could_not_check'))",
		);
	const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
	const offset = args.offset ?? 0;
	const limit = Math.min(args.limit ?? 100, 300);
	const [count, rows] = await env.DB.batch<Record<string, string | number>>([
		env.DB.prepare(`SELECT count(*) AS total FROM facts ${filter}`).bind(...binds),
		env.DB.prepare(`SELECT id,status,label,lane,substr(text,1,120) AS text FROM facts ${filter} ORDER BY id LIMIT ? OFFSET ?`).bind(...binds, limit, offset),
	]);
	const total = Number(count!.results[0]!.total);
	const lines = rows!.results.map((f) => `${f.id} [${f.status}, ${f.label}, ${f.lane}] ${f.text}`);
	lines.push(`${total} facts${total > offset + limit ? `; showing ${offset + 1} to ${offset + limit}, pass offset for more` : ""}`);
	return lines.join("\n");
}

/** A table of attributes across products, computed from served facts. Each cell names its facts. */
export async function compare(env: Env, args: { keys?: string[]; products?: string[]; include_proposed?: boolean; as_of?: string }): Promise<string> {
	const statuses = args.include_proposed ? "('checked', 'contested', 'proposed')" : "('checked', 'contested')";
	const date = args.as_of ?? today();
	const filters = [
		"key IS NOT NULL",
		"subject IS NOT NULL",
		`status IN ${statuses}`,
		"COALESCE(json_extract(data,'$.valid_from'),date)<=?",
		"(json_extract(data,'$.valid_to') IS NULL OR json_extract(data,'$.valid_to')>=?)",
	];
	const binds = [date, date];
	if (args.products?.length) {
		filters.push("subject IN (SELECT value FROM json_each(?))");
		binds.push(JSON.stringify(args.products));
	}
	if (args.keys?.length) {
		filters.push("key IN (SELECT value FROM json_each(?))");
		binds.push(JSON.stringify(args.keys));
	}
	const rows = await env.DB.prepare(`SELECT id,status,subject,key,value FROM facts WHERE ${filters.join(" AND ")} ORDER BY id`)
		.bind(...binds)
		.all<FactRow>();
	const replacements = await env.DB.prepare(`SELECT json_extract(data,'$.replaces_comparison') AS prior FROM facts WHERE status='checked'
		AND json_type(data,'$.replaces_comparison')='text' AND json_extract(data,'$.valid_from')<=?`)
		.bind(date)
		.all<{ prior: string }>();
	const ended = new Set(replacements.results.map((r) => r.prior));
	const facts = rows.results.filter((f) => !ended.has(f.id));
	const products = args.products?.length ? args.products : [...new Set(facts.map((f) => f.subject!))].sort();
	const cells = new Map<string, FactRow[]>();
	const place = (key: string, subject: string): string => `${key}\u0000${subject}`;
	for (const fact of facts) {
		const at = place(fact.key!, fact.subject!);
		cells.set(at, [...(cells.get(at) ?? []), fact]);
	}
	const keys = args.keys?.length ? args.keys : [...new Set(facts.map((f) => f.key!))].sort();
	const lines = [`| Attribute | ${products.join(" | ")} |`, `|---|${products.map(() => "---|").join("")}`];
	for (const key of keys) {
		const row = products.map((product) => {
			const cell = cells.get(place(key, product));
			if (!cell) return "unknown";
			const values: string[] = [];
			for (const fact of cell) {
				const value = json<unknown>(fact.value, fact.value);
				for (const item of Array.isArray(value) ? value : [value]) {
					const text = String(item).replace(/\|/g, "/");
					if (!values.includes(text)) values.push(text);
				}
			}
			const marks = cell.map((f) => f.id + (f.status === "checked" ? "" : f.status === "contested" ? "!" : "?")).join(" ");
			return `${values.join(", ")} (${marks})`;
		});
		lines.push(`| \`${key}\` | ${row.join(" | ")} |`);
	}
	lines.push(
		"",
		`Effective on ${date}, using currently served evidence.`,
		'"unknown" means no served fact fills the cell, not that the product lacks the thing. ! marks a contested fact, ? a proposed one.',
	);
	return lines.join("\n");
}
