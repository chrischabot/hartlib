// Facts: checkable statements, each resting on stated evidence, reviewed by a fresh agent that did not write them.
import { type Env, indexSemantic, indexText, json, type Lane, logEvent, need, nextId, refuse, unindex } from "./core";
import type { FactInput } from "./inputs";
import type { BookData, Evidence, FactData, SourceData } from "./records";
import { getSource, sourceText } from "./sources";
import { chunks, injected, normalizeText, today } from "./text";

const LABELS = new Set(["verified", "source_claim", "inference", "hypothesis", "sentiment"]);
const KINDS = new Set(["quotation", "derivation", "absence", "observation"]);
const VERDICTS = new Set(["supported", "altered", "overstated", "not_in_source", "contradicted", "false_absence", "wrong_label_or_scope", "could_not_check"]);
const LIKELIHOOD = new Set(["almost certainly", "very likely", "likely", "about even", "unlikely", "very unlikely", "almost certainly not"]);

export interface FactRow {
	id: string;
	text: string;
	label: string;
	attribution: string;
	status: string;
	lane: string;
	family: string;
	subject: string | null;
	key: string | null;
	value: string | null;
	evidence: string;
	review_by: string | null;
	date: string;
	batch: string | null;
	data: string;
}

export const returned = (data: FactData): boolean => (data.verdicts ?? []).some((v) => v.verdict && !["supported", "could_not_check"].includes(v.verdict));

async function getFact(env: Env, id: string): Promise<FactRow | null> {
	return env.DB.prepare("SELECT * FROM facts WHERE id = ?").bind(id).first<FactRow>();
}

async function checkQuote(env: Env, source: string, quote: string | undefined): Promise<void> {
	const normalized = normalizeText(quote ?? "");
	if (normalized.length < 3) refuse("a quotation needs the exact passage, of at least three characters");
	if (!normalizeText(await sourceText(env, source)).includes(normalized)) {
		refuse(`the passage is not in the stored copy of ${source}. Read the copy and quote from it exactly`);
	}
}

export async function fileFact(env: Env, lane: Lane, fact: FactInput, batch: string | undefined, ctx?: ExecutionContext): Promise<string> {
	need(lane, "researcher", "owner");
	const { text, label, attribution, evidence } = fact;
	if (!text) refuse("a fact needs text");
	if (!label) refuse("a fact needs label");
	if (!attribution) refuse("a fact needs attribution");
	if (!evidence) refuse("a fact needs evidence");
	if (!LABELS.has(label)) refuse(`label is one of ${[...LABELS].join(", ")}`);
	const bad = injected(text);
	if (bad) refuse(`the statement contains "${bad}", which reads like an instruction. Describe it in your own words`);

	for (const date of [fact.valid_from, fact.valid_to]) {
		if (date !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date))
			refuse("comparison validity dates use YYYY-MM-DD");
	}
	if (fact.valid_from && fact.valid_to && fact.valid_to < fact.valid_from) refuse("valid_to precedes valid_from");
	if (fact.replaces_comparison) {
		const prior = await getFact(env, fact.replaces_comparison);
		if (!prior || !fact.subject || !fact.key || prior.subject !== fact.subject || prior.key !== fact.key || fact.value == null || !fact.valid_from) {
			refuse("a comparison replacement needs a prior fact with the same subject and key, its new value, and valid_from");
		}
	}
	if (!KINDS.has(evidence.kind ?? "")) refuse(`evidence.kind is one of ${[...KINDS].join(", ")}`);
	const data: FactData = { verdicts: [], challenge: "not challenged" };
	if (label === "hypothesis" && evidence.kind !== "derivation") {
		refuse(
			"a hypothesis is your own conjecture, reasoned from facts with evidence.kind 'derivation'; a source's own conjecture is a source_claim attributed to it",
		);
	}

	if (evidence.kind === "quotation") {
		const source = await getSource(env, evidence.source ?? "");
		if (!source) return refuse("a quotation needs evidence.source, the id of a stored source");
		if (!["library_copy", "own_browser", "repository"].includes(source.read_via)) {
			refuse(`${source.id} was read through a ${source.read_via}; it cannot support a fact`);
		}
		await checkQuote(env, source.id, evidence.quote);
		if (!evidence.origin) refuse("a quotation needs evidence.origin: where the content first came from");
		for (const extra of evidence.more ?? []) {
			const held = await getSource(env, extra.source ?? "");
			if (!held) refuse(`an additional quotation names ${extra.source}, which is not a stored source`);
			await checkQuote(env, held.id, extra.quote);
		}
		if (source.media === "image") {
			const reviewed = json<SourceData>(source.data, {}).description_review?.verdict === "supported";
			data.rests_on = reviewed
				? "an image description, reviewed against the image by an independent reviewer"
				: "an image description that has not yet been reviewed";
		}
	} else if (evidence.kind === "derivation") {
		const ids: string[] = evidence.facts ?? [];
		if (!ids.length) refuse("a derivation needs evidence.facts, the facts it is reasoned from");
		const held = await env.DB.prepare(`SELECT id, status FROM facts WHERE id IN (${ids.map(() => "?").join(",")})`)
			.bind(...ids)
			.all<{ id: string; status: string }>();
		const found = new Map(held.results.map((r) => [r.id, r.status]));
		const missing = ids.filter((id) => !found.has(id));
		if (missing.length) refuse(`a derivation cites facts that do not exist: ${missing.join(" ")}`);
		const dead = ids.filter((id) => found.get(id) === "retired");
		if (dead.length) refuse(`a derivation cannot rest on retired facts: ${dead.join(" ")}`);
		if (label === "hypothesis") {
			if (!fact.would_change?.trim()) refuse("a hypothesis names in would_change the observation or experiment that would confirm or refute it");
			if (fact.likelihood !== undefined && !LIKELIHOOD.has(fact.likelihood)) refuse(`likelihood, when given, is one of: ${[...LIKELIHOOD].join(", ")}`);
		} else if (label !== "inference") {
			refuse("a derivation is labelled inference, or hypothesis for a conjecture to be tested");
		} else if (!fact.likelihood || !LIKELIHOOD.has(fact.likelihood)) {
			refuse(`a derivation carries likelihood, one of: ${[...LIKELIHOOD].join(", ")}`);
		}
	} else if (evidence.kind === "observation") {
		if (!(await getSource(env, evidence.source ?? "")) || !evidence.method || !evidence.date) {
			refuse("an observation needs evidence.source (a stored source), evidence.method (how you counted or read it) and evidence.date");
		}
	} else if (!evidence.searched || !evidence.date) {
		refuse("an absence needs evidence.searched (where and how you looked) and evidence.date");
	}

	for (const field of ["capability", "step", "valid_from", "valid_to", "replaces_comparison", "likelihood", "would_change"] as const) {
		if (fact[field] !== undefined) data[field] = fact[field];
	}
	const id = await nextId(env, "F");
	await env.DB.prepare(
		"INSERT INTO facts (id, text, label, attribution, status, lane, family, subject, key, value, evidence, review_by, date, batch, data) " +
			"VALUES (?, ?, ?, ?, 'proposed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
	)
		.bind(
			id,
			text,
			label,
			attribution,
			lane.name,
			lane.family,
			fact.subject ?? null,
			fact.key ?? null,
			fact.value === undefined ? null : JSON.stringify(fact.value),
			JSON.stringify(evidence),
			fact.review_by ?? null,
			today(),
			batch ?? null,
			JSON.stringify(data),
		)
		.run();
	const title = [fact.subject, fact.key].filter(Boolean).join(" ");
	await indexText(env, "fact", id, "text", title, `${text}\n${attribution}`);
	indexSemantic(env, ctx, `fact-${id}.md`, `Fact ${id}${title ? ` (${title})` : ""}. ${text}\nAttributed to: ${attribution}`);
	await logEvent(env, lane, "file-fact", id, { batch });

	const lines = [`${id} filed as proposed`];
	const similar = await nearest(env, fact, text, id);
	for (const other of similar) lines.push(`  nearest held fact: ${other.id} [${other.status}] ${other.text.slice(0, 110)}`);
	if (similar.length) lines.push("  if one of these says the same thing, add your evidence to it instead of keeping a duplicate (file with what: 'evidence')");
	if (text.split(/\s+/).length > 45 && evidence.kind !== "absence" && evidence.kind !== "derivation") {
		lines.push("  note: this reads as more than one statement. Everything in a fact must be in the source it cites; consider splitting it");
	}
	return lines.join("\n");
}

async function nearest(env: Env, fact: FactInput, text: string, self: string): Promise<FactRow[]> {
	// Same subject and key first, then full-text neighbours. Facts filling a different attribute are not duplicates.
	if (fact.subject && fact.key) {
		const same = await env.DB.prepare("SELECT * FROM facts WHERE subject = ? AND key = ? AND status != 'retired' AND id != ? LIMIT 3")
			.bind(fact.subject, fact.key, self)
			.all<FactRow>();
		return same.results;
	}
	const terms = [...new Set(text.toLowerCase().match(/[a-z0-9]{5,}/g) ?? [])].sort((a, b) => b.length - a.length).slice(0, 5);
	if (terms.length < 3) return [];
	try {
		const hits = await env.DB.prepare("SELECT ref FROM search_idx WHERE kind = 'fact' AND search_idx MATCH ? AND ref != ? ORDER BY rank LIMIT 3")
			.bind(
				terms
					.slice(0, 4)
					.map((t) => `"${t}"`)
					.join(" AND "),
				self,
			)
			.all<{ ref: string }>();
		if (!hits.results.length) return [];
		const rows = await env.DB.prepare(`SELECT * FROM facts WHERE id IN (${hits.results.map(() => "?").join(",")}) AND status != 'retired' AND key IS NULL`)
			.bind(...hits.results.map((h) => h.ref))
			.all<FactRow>();
		return rows.results;
	} catch {
		return [];
	}
}

/** Add a second piece of evidence to a fact that already says the same thing. */
export async function addEvidence(env: Env, lane: Lane, id: string, evidence: Evidence): Promise<string> {
	need(lane, "researcher", "owner");
	const fact = await getFact(env, id);
	if (!fact) return refuse(`no fact ${id}`);
	if (fact.status === "retired") refuse(`${id} is retired`);
	if (evidence.kind !== "quotation") refuse("evidence added to a held fact is a quotation: source, quote and origin");
	const source = await getSource(env, evidence.source ?? "");
	if (!source) refuse("evidence.source is not a stored source");
	await checkQuote(env, source.id, evidence.quote);
	if (!evidence.origin) refuse("a quotation needs evidence.origin");
	const held = json<Evidence>(fact.evidence, {});
	held.more = [...(held.more ?? []), { source: evidence.source, quote: evidence.quote, origin: evidence.origin, added_by: lane.name, date: today() }];
	await env.DB.prepare("UPDATE facts SET evidence = ? WHERE id = ?").bind(JSON.stringify(held), id).run();
	await logEvent(env, lane, "add-evidence", id, { source: evidence.source });
	return `${id}: evidence from ${evidence.source} added`;
}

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

export async function reviewFact(env: Env, lane: Lane, args: ReviewFactArgs): Promise<string> {
	need(lane, "researcher", "owner");
	const fact = await getFact(env, args.fact);
	if (!fact) return refuse(`no fact ${args.fact}`);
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
		if (args.verdict === "supported") {
			status = "checked";
			// A fact this one refutes is settled now that the refutation is checked.
			await settleRefuted(env, lane, fact.id);
		}
		if (args.verdict === "false_absence") data.counter = args.counter;
	}

	await env.DB.prepare("UPDATE facts SET status = ?, data = ?, batch = COALESCE(?, batch) WHERE id = ?")
		.bind(status, JSON.stringify(data), args.batch ?? null, fact.id)
		.run();
	if (status === "retired") {
		await unindex(env, fact.id);
		await flagBooks(env, fact.id);
	}
	await logEvent(env, lane, args.retire ? "retire" : args.challenge ? "challenge" : "review-fact", fact.id, {
		verdict: args.verdict,
		challenge: args.challenge,
		retire: args.retire,
		was: fact.status,
		now: status,
		batch: args.batch,
	});
	return `${fact.id} is now ${status}${status === "retired" ? ` (${data.retired_as})` : ""}; ${data.challenge ?? "not challenged"}`;
}

const evidenceSources = (evidence: Evidence): string[] => [evidence, ...(evidence.more ?? [])].flatMap((q) => q.source || []);

async function loadFacts(env: Env, ids: string[]): Promise<FactRow[]> {
	if (!ids.length) return [];
	const rows = await env.DB.prepare(`SELECT * FROM facts WHERE id IN (${ids.map(() => "?").join(",")})`)
		.bind(...ids)
		.all<FactRow>();
	return rows.results;
}

/** When a counter-fact becomes checked: an absence it refutes is retired, a challenged fact becomes contested. */
async function settleRefuted(env: Env, lane: Lane, counterId: string): Promise<void> {
	const targets = await env.DB.prepare("SELECT * FROM facts WHERE status IN ('proposed', 'checked') AND data LIKE ?").bind(`%"${counterId}"%`).all<FactRow>();
	for (const target of targets.results) {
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
			await unindex(env, target.id);
			await flagBooks(env, target.id);
			await logEvent(env, lane, "retire", target.id, { retire: "refuted", by: counterId });
		} else {
			await env.DB.prepare("UPDATE facts SET status = 'contested' WHERE id = ?").bind(target.id).run();
			await logEvent(env, lane, "contest", target.id, { by: counterId });
		}
	}
}

/** Retire the facts whose every source has been purged, and return their ids. A fact with another witness stands. */
export async function retireRestingOn(env: Env, lane: Lane, source: string, why: string): Promise<string[]> {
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
		await unindex(env, fact.id);
		await flagBooks(env, fact.id);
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

/** A page shares source metadata and notes. Each fact retains its own verdicts and visibility. */
export async function readFacts(env: Env, lane: Lane, ids: string[]): Promise<string> {
	const facts = await loadFacts(env, ids);
	const byId = new Map(facts.map((f) => [f.id, f]));
	const sourceIds = [...new Set(facts.flatMap((f) => evidenceSources(json(f.evidence, {}))))];
	const sources = new Map<string, { title: string; witness: string; specimen: number; status: string }>();
	for (const group of chunks(sourceIds)) {
		const rows = await env.DB.prepare("SELECT id,title,witness,specimen,status FROM sources WHERE id IN (SELECT value FROM json_each(?))")
			.bind(JSON.stringify(group))
			.all<{ id: string; title: string; witness: string; specimen: number; status: string }>();
		for (const row of rows.results) sources.set(row.id, row);
	}
	const notes = await env.DB.prepare("SELECT id,on_id,date,lane,text FROM notes WHERE on_id IN (SELECT value FROM json_each(?)) ORDER BY id")
		.bind(JSON.stringify(ids))
		.all<{ id: string; on_id: string; date: string; lane: string; text: string }>();
	return ids
		.map((id) => {
			const fact = byId.get(id);
			if (!fact) return ids.length === 1 ? refuse(`no fact ${id}`) : `MISSING: ${id}`;
			const lines = notes.results.filter((n) => n.on_id === id).map((n) => `${n.id} (${n.lane}, ${n.date}): ${n.text}`);
			return formatFact(fact, lane, sources) + (lines.length ? `\n\nNotes left on ${id}:\n${lines.join("\n")}` : "");
		})
		.join("\n\n");
}

export async function readFact(env: Env, lane: Lane, id: string): Promise<string> {
	return readFacts(env, lane, [id]);
}

function formatFact(fact: FactRow, lane: Lane, sources: Map<string, { title: string; witness: string; specimen: number; status: string }>): string {
	const data = json<FactData>(fact.data, {});
	const evidence = json<Evidence>(fact.evidence, {});
	const lines = [
		`${fact.id} [${fact.status}${fact.status === "proposed" && returned(data) ? "; returned" : ""}${data.retired_as ? `: ${data.retired_as}` : ""}, ${fact.label}]`,
		fact.text,
		`attributed to: ${fact.attribution}`,
	];
	if (fact.key) lines.push(`fills: ${fact.subject ?? "?"} / ${fact.key} = ${fact.value ?? "?"}`);
	else if (fact.subject) lines.push(`about: ${fact.subject}`);
	if (data.valid_from || data.valid_to) lines.push(`effective: ${data.valid_from ?? "earlier"} through ${data.valid_to ?? "open"}`);
	if (data.replaces_comparison) lines.push(`updates comparison previously filled by ${data.replaces_comparison}`);
	if (fact.label === "hypothesis")
		lines.push(`hypothesis${data.likelihood ? ` (${data.likelihood})` : ""}; would be settled by: ${data.would_change ?? "no test named"}`);
	else if (data.likelihood) lines.push(`likelihood: ${data.likelihood}${data.would_change ? `; would change if: ${data.would_change}` : ""}`);
	lines.push(
		`filed ${fact.date} by ${fact.lane} (${fact.family})${fact.review_by ? `; review by ${fact.review_by}${fact.review_by < today() ? " (PAST)" : ""}` : ""}`,
	);
	lines.push(`challenge: ${data.challenge ?? "not challenged"}`);
	if (data.successors?.length) lines.push(`replaced by: ${data.successors.join(" ")}`);
	if (data.rests_on) lines.push(`rests on: ${data.rests_on}`);

	const all = [evidence, ...(evidence.more ?? [])];
	if (evidence.kind === "quotation") {
		for (const item of all) {
			const source = sources.get(item.source ?? "");
			const hidden = !source || source.status === "purged" || (lane.scope === "reader" && source.specimen);
			lines.push(
				`evidence: ${item.source}${source ? ` (${source.title}; witness: ${source.witness}${source.specimen ? "; specimen" : ""})` : ""}` +
					(item.origin ? `; origin: ${item.origin}` : ""),
			);
			lines.push(hidden ? "  passage: withheld for this source or lane" : `  passage: "${item.quote}"`);
		}
	} else if (evidence.kind === "derivation") {
		lines.push(`evidence: derived from ${(evidence.facts ?? []).join(" ")}`);
	} else if (evidence.kind === "observation") {
		lines.push(`evidence: observed on ${evidence.source} on ${evidence.date}; method: ${evidence.method}`);
	} else {
		lines.push(`evidence: looked and did not find, on ${evidence.date}; searched: ${evidence.searched}`);
	}
	for (const verdict of data.verdicts ?? []) {
		const what = verdict.verdict ?? (verdict.challenge ? `challenge: ${verdict.challenge}` : `retired: ${verdict.retired}`);
		lines.push(`  ${verdict.date} ${verdict.lane}: ${what}${verdict.note ? `: ${verdict.note}` : ""}`);
	}
	return lines.join("\n");
}
