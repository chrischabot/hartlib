// Reviewing facts: verdicts by a fresh agent that did not write them, challenges, retirement, and what follows from each.
import { type Env, json, type Lane, logEvent, need, Refusal, refuse, unindexing } from "./core";
import { evidenceSources, type FactRow, getFact, loadFacts } from "./facts";
import { unindexSemantic } from "./meaning";
import type { BookData, FactData } from "./records";
import { now, today } from "./text";

const VERDICTS = new Set(["supported", "altered", "overstated", "not_in_source", "contradicted", "false_absence", "wrong_label_or_scope", "could_not_check"]);

export interface ReviewFactArgs {
	fact: string;
	verdict?: string;
	note?: string;
	challenge?: "counter_evidence" | "nothing_found";
	counter?: string[];
	retire?: "superseded" | "redundant" | "refuted";
	successors?: string[];
	batch?: string;
}

/** What a verdict, a challenge or a retirement makes of a fact. */
async function judged(env: Env, lane: Lane, fact: FactRow, args: ReviewFactArgs): Promise<{ status: string; data: FactData }> {
	const data = json<FactData>(fact.data, {});
	data.verdicts ??= [];
	let status = fact.status;

	if (args.retire) {
		if (args.retire === "superseded" && !args.successors?.length) refuse("retiring a fact as superseded needs successors, the facts that replace it");
		status = "retired";
		data.retired_as = args.retire;
		data.successors = args.successors ?? [];
		data.verdicts.push({ lane: lane.name, retired: args.retire, successors: args.successors ?? [], note: args.note, date: today() });
	} else if (args.challenge) {
		if (args.challenge === "counter_evidence") {
			const counters = await loadFacts(env, args.counter ?? []);
			if (!counters.length) refuse("counter-evidence needs counter, the facts you filed for what you found");
			const attached = new Set(evidenceSources(json(fact.evidence, {})));
			if (counters.some((c) => evidenceSources(json(c.evidence, {})).some((s) => attached.has(s)))) {
				refuse("a refutation cites a source that is not already attached to the fact");
			}
			data.challenge = `challenged, counter-evidence found (${counters.map((c) => c.id).join(" ")})`;
			data.counter = counters.map((c) => c.id);
			if (counters.every((c) => c.status === "checked")) status = "contested";
		} else {
			if (!args.note) refuse("'nothing found' needs note: the queries and places you tried");
			data.challenge = "challenged, nothing found";
		}
		data.verdicts.push({ lane: lane.name, challenge: args.challenge, counter: args.counter, note: args.note, date: today() });
	} else {
		if (!args.verdict || !VERDICTS.has(args.verdict)) refuse(`verdict is one of ${[...VERDICTS].join(", ")}`);
		if (args.verdict !== "supported" && !args.note) refuse("any verdict but 'supported' needs note: what the source says");
		if (fact.status === "retired") refuse(`${fact.id} is retired`);
		if (args.verdict === "false_absence" && !args.counter?.length) refuse("false_absence needs counter, the fact you filed for what you found");
		data.verdicts.push({ lane: lane.name, verdict: args.verdict, counter: args.counter, note: args.note, date: today() });
		if (args.verdict === "supported") status = "checked";
		if (args.verdict === "false_absence") data.counter = args.counter;
	}
	return { status, data };
}

/** The facts that wait on others: few, and in an index of their own. It is named, because SQLite on its own goes by the status, which is that of thousands. */
const WAITING = "SELECT * FROM facts INDEXED BY facts_counter WHERE json_type(data, '$.counter') = 'array' AND status IN ('proposed', 'checked')";

/** held is the fact as a caller has just read it, to save reading it again. */
export async function reviewFact(env: Env, lane: Lane, args: ReviewFactArgs, ctx?: ExecutionContext, held?: FactRow): Promise<string> {
	need(lane, "researcher", "owner");
	for (let tries = 3; tries > 0; tries--) {
		const fact: FactRow | null = held ?? (await getFact(env, args.fact));
		held = undefined;
		if (!fact) return refuse(`no fact ${args.fact}`);
		const { status, data } = await judged(env, lane, fact, args);
		const detail = { verdict: args.verdict, challenge: args.challenge, retire: args.retire, was: fact.status, now: status, batch: args.batch };
		// Written only on the fact as it was read, so that of two verdicts given at once neither is lost.
		const [, saved, waiting] = await env.DB.batch<FactRow>([
			env.DB.prepare("INSERT INTO events (at, lane, action, ref, detail) SELECT ?, ?, ?, id, ? FROM facts WHERE id = ? AND status = ? AND data = ?").bind(
				now(),
				lane.name,
				args.retire ? "retire" : args.challenge ? "challenge" : "review-fact",
				JSON.stringify(detail),
				fact.id,
				fact.status,
				fact.data,
			),
			env.DB.prepare("UPDATE facts SET status = ?, data = ?, batch = COALESCE(?, batch) WHERE id = ? AND status = ? AND data = ?").bind(
				status,
				JSON.stringify(data),
				args.batch ?? null,
				fact.id,
				fact.status,
				fact.data,
			),
			...(args.verdict === "supported" && !args.retire && !args.challenge ? [env.DB.prepare(WAITING)] : []),
		]);
		if (!saved!.meta.changes) continue;
		// A fact this one refutes is settled now that the refutation is checked.
		if (waiting) await settleRefuted(env, lane, fact.id, waiting.results, ctx);
		if (status === "retired") await withdrawFromView(env, fact.id, ctx);
		return `${fact.id} is now ${status}${status === "retired" ? ` (${data.retired_as})` : ""}; ${data.challenge ?? "not challenged"}`;
	}
	return refuse(`${args.fact} is being reviewed by others at this moment. Read it, then give your verdict again`);
}

/** Many verdicts in one call. Each is recorded or refused on its own, in the order given. */
export async function reviewFacts(env: Env, lane: Lane, items: ReviewFactArgs[], ctx?: ExecutionContext): Promise<string> {
	need(lane, "researcher", "owner");
	const held = new Map((await loadFacts(env, [...new Set(items.map((item) => item.fact))])).map((fact) => [fact.id, fact]));
	const lines: string[] = [];
	for (const item of items) {
		try {
			const fact = held.get(item.fact);
			// A fact named twice is read again, because the first verdict changed it.
			held.delete(item.fact);
			lines.push(await reviewFact(env, lane, item, ctx, fact));
		} catch (error) {
			if (!(error instanceof Refusal)) throw error;
			lines.push(`REFUSED (${item.fact}): ${error.message}`);
		}
	}
	return lines.join("\n");
}

/** A retired fact is found by no search, and the chapters that cite it are marked. */
async function withdrawFromView(env: Env, id: string, ctx?: ExecutionContext): Promise<void> {
	await env.DB.batch(unindexing(env, [id]));
	await flagBooks(env, id);
	const gone = unindexSemantic(env, [`fact-${id}`]);
	if (ctx) ctx.waitUntil(gone);
	else await gone;
}

/** When a counter-fact becomes checked: an absence it refutes is retired, a challenged fact becomes contested. */
async function settleRefuted(env: Env, lane: Lane, counterId: string, waiting: FactRow[], ctx?: ExecutionContext): Promise<void> {
	for (const target of waiting) {
		const data = json<FactData>(target.data, {});
		if (!(data.counter ?? []).includes(counterId)) continue;
		const others = await loadFacts(
			env,
			(data.counter as string[]).filter((id) => id !== counterId),
		);
		if (others.some((o) => o.status !== "checked")) continue;
		const falseAbsence = (data.verdicts ?? []).some((v) => v.verdict === "false_absence");
		if (falseAbsence) {
			data.retired_as = "refuted";
			data.successors = data.counter;
			await env.DB.prepare("UPDATE facts SET status = 'retired', data = ? WHERE id = ?").bind(JSON.stringify(data), target.id).run();
			await withdrawFromView(env, target.id, ctx);
			await logEvent(env, lane, "retire", target.id, { retire: "refuted", by: counterId });
		} else {
			await env.DB.prepare("UPDATE facts SET status = 'contested' WHERE id = ?").bind(target.id).run();
			await logEvent(env, lane, "contest", target.id, { by: counterId });
		}
	}
}

/** Retire the facts whose every source has been purged, and return their ids. A fact with another witness stands. */
export async function retireRestingOn(env: Env, lane: Lane, source: string, why: string, ctx?: ExecutionContext): Promise<string[]> {
	const citing = await env.DB.prepare("SELECT * FROM facts WHERE status != 'retired' AND evidence LIKE ?").bind(`%"${source}"%`).all<FactRow>();
	const retired: string[] = [];
	for (const fact of citing.results) {
		const sources = evidenceSources(json(fact.evidence, {}));
		if (!sources.includes(source)) continue;
		const standing = await env.DB.prepare("SELECT count(*) AS n FROM sources WHERE status != 'purged' AND id IN (SELECT value FROM json_each(?))")
			.bind(JSON.stringify(sources))
			.first<{ n: number }>();
		if (standing?.n) continue;
		const data = json<FactData>(fact.data, {});
		data.retired_as = "source purged";
		data.verdicts = [...(data.verdicts ?? []), { lane: lane.name, retired: data.retired_as, note: why, date: today() }];
		await env.DB.prepare("UPDATE facts SET status = 'retired', data = ? WHERE id = ?").bind(JSON.stringify(data), fact.id).run();
		await withdrawFromView(env, fact.id, ctx);
		await logEvent(env, lane, "retire", fact.id, { retire: data.retired_as, by: source });
		retired.push(fact.id);
	}
	return retired;
}

/** Mark the chapters of books that cite a fact which is no longer served, so that a researcher revises them. */
async function flagBooks(env: Env, factId: string): Promise<void> {
	const books = await env.DB.prepare(
		"SELECT b.id, b.data, t.text FROM books b JOIN book_text t ON t.book_id = b.id AND t.edition = b.edition WHERE b.folded_into IS NULL AND t.text LIKE ?",
	)
		.bind(`%[^${factId}]%`)
		.all<{ id: string; data: string; text: string }>();
	for (const book of books.results) {
		const data = json<BookData>(book.data, {});
		const chapters: Record<string, string> = data.needs_revision ?? {};
		let current = "(before the first chapter)";
		for (const line of book.text.split("\n")) {
			if (line.startsWith("## ")) current = line.slice(3).trim();
			if (line.includes(`[^${factId}]`)) chapters[current] = `cites ${factId}, which is no longer served`;
		}
		data.needs_revision = chapters;
		await env.DB.prepare("UPDATE books SET data = ? WHERE id = ?").bind(JSON.stringify(data), book.id).run();
	}
}
