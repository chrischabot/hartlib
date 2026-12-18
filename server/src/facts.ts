// Facts: checkable statements, each resting on stated evidence. How they are judged is in fact-review.ts.
import { type Env, eventOf, indexing, json, type Lane, logEvent, need, nextId, refuse } from "./core";
import type { FactInput } from "./inputs";
import { indexSemantic } from "./meaning";
import type { Evidence, FactData, SourceData } from "./records";
import { getSource, type SourceRow, sourceText } from "./sources";
import { injected, normalizeText, today } from "./text";

const LABELS = new Set(["verified", "source_claim", "inference", "hypothesis", "sentiment"]);
const KINDS = new Set(["quotation", "derivation", "absence", "observation"]);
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

export async function getFact(env: Env, id: string): Promise<FactRow | null> {
	return env.DB.prepare("SELECT * FROM facts WHERE id = ?").bind(id).first<FactRow>();
}

/** The sources that one call quotes from. A page that many facts rest on is fetched and prepared once. */
export class Quoted {
	private rows = new Map<string, Promise<SourceRow | null>>();
	private words = new Map<string, Promise<string>>();
	constructor(private env: Env) {}

	row(id: string): Promise<SourceRow | null> {
		const held = this.rows.get(id) ?? getSource(this.env, id);
		this.rows.set(id, held);
		return held;
	}

	async check(source: string, quote: string | undefined): Promise<void> {
		const wanted = normalizeText(quote ?? "");
		if (wanted.length < 3) refuse("a quotation needs the exact passage, of at least three characters");
		const words = this.words.get(source) ?? sourceText(this.env, source).then(normalizeText);
		this.words.set(source, words);
		const text = await words;
		// A few pages are books in themselves, and many of those together would fill the Worker's memory.
		if (text.length > 1_000_000) this.words.delete(source);
		if (!text.includes(wanted)) refuse(`the passage is not in the stored copy of ${source}. Read the copy and quote from it exactly`);
	}
}

export async function fileFact(
	env: Env,
	lane: Lane,
	fact: FactInput,
	batch: string | undefined,
	ctx?: ExecutionContext,
	quoted = new Quoted(env),
): Promise<string> {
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
		const source = await quoted.row(evidence.source ?? "");
		if (!source) return refuse("a quotation needs evidence.source, the id of a stored source");
		if (!["library_copy", "own_browser", "repository"].includes(source.read_via)) {
			refuse(`${source.id} was read through a ${source.read_via}; it cannot support a fact`);
		}
		await quoted.check(source.id, evidence.quote);
		if (!evidence.origin) refuse("a quotation needs evidence.origin: where the content first came from");
		for (const extra of evidence.more ?? []) {
			const held = await quoted.row(extra.source ?? "");
			if (!held) refuse(`an additional quotation names ${extra.source}, which is not a stored source`);
			await quoted.check(held.id, extra.quote);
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
		if (!(await quoted.row(evidence.source ?? "")) || !evidence.method || !evidence.date) {
			refuse("an observation needs evidence.source (a stored source), evidence.method (how you counted or read it) and evidence.date");
		}
	} else if (!evidence.searched || !evidence.date) {
		refuse("an absence needs evidence.searched (where and how you looked) and evidence.date");
	}

	for (const field of ["capability", "step", "valid_from", "valid_to", "replaces_comparison", "likelihood", "would_change"] as const) {
		if (fact[field] !== undefined) data[field] = fact[field];
	}
	const id = await nextId(env, "F");
	const title = [fact.subject, fact.key].filter(Boolean).join(" ");
	// The fact, its entry in the index and its line in the log are filed together or not at all.
	await env.DB.batch([
		env.DB.prepare(
			"INSERT INTO facts (id, text, label, attribution, status, lane, family, subject, key, value, evidence, review_by, date, batch, data) " +
				"VALUES (?, ?, ?, ?, 'proposed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		).bind(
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
		),
		...indexing(env, "fact", id, "text", title, `${text}\n${attribution}`),
		eventOf(env, lane, "file-fact", id, { batch }),
	]);
	indexSemantic(env, ctx, [{ name: `fact-${id}.md`, content: `Fact ${id}${title ? ` (${title})` : ""}. ${text}\nAttributed to: ${attribution}` }]);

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
	await new Quoted(env).check(source.id, evidence.quote);
	if (!evidence.origin) refuse("a quotation needs evidence.origin");
	const held = json<Evidence>(fact.evidence, {});
	held.more = [...(held.more ?? []), { source: evidence.source, quote: evidence.quote, origin: evidence.origin, added_by: lane.name, date: today() }];
	await env.DB.prepare("UPDATE facts SET evidence = ? WHERE id = ?").bind(JSON.stringify(held), id).run();
	await logEvent(env, lane, "add-evidence", id, { source: evidence.source });
	return `${id}: evidence from ${evidence.source} added`;
}

export const evidenceSources = (evidence: Evidence): string[] => [evidence, ...(evidence.more ?? [])].flatMap((q) => q.source || []);

export async function loadFacts(env: Env, ids: string[]): Promise<FactRow[]> {
	if (!ids.length) return [];
	const rows = await env.DB.prepare("SELECT * FROM facts WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<FactRow>();
	return rows.results;
}

/** A page shares source metadata and notes. Each fact retains its own verdicts and visibility. */
export async function readFacts(env: Env, lane: Lane, ids: string[]): Promise<string> {
	const [facts, notes] = await Promise.all([
		loadFacts(env, ids),
		env.DB.prepare("SELECT id,on_id,date,lane,text FROM notes WHERE on_id IN (SELECT value FROM json_each(?)) ORDER BY id")
			.bind(JSON.stringify(ids))
			.all<{ id: string; on_id: string; date: string; lane: string; text: string }>(),
	]);
	const byId = new Map(facts.map((f) => [f.id, f]));
	const sourceIds = [...new Set(facts.flatMap((f) => evidenceSources(json(f.evidence, {}))))];
	const rows = sourceIds.length
		? await env.DB.prepare("SELECT id,title,witness,specimen,status FROM sources WHERE id IN (SELECT value FROM json_each(?))")
				.bind(JSON.stringify(sourceIds))
				.all<{ id: string; title: string; witness: string; specimen: number; status: string }>()
		: { results: [] };
	const sources = new Map(rows.results.map((row) => [row.id, row]));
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
