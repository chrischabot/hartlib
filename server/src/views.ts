// What a visitor is shown: the brief, records by id, lists of them, and history.
import { citedIn, listBooks, readBook } from "./books";
import { type Env, json, type Lane, logEvent, need, refuse } from "./core";
import { addressedTo, type InquiryRow, notesOn, openRequests, type RequestRow, readInquiry, readRequest } from "./desk";
import { readFact, readFacts } from "./facts";
import { HANDBOOK } from "./handbook.gen";
import { readMedia } from "./media";
import { listMedia } from "./media-find";
import { pictureFor } from "./pictures";
import type { BookData, FactData, RequestData } from "./records";
import { getSource, readSource, type SourceRow } from "./sources";
import { listFacts } from "./tables";
import { footnotes, today } from "./text";

// --- brief

async function counts(env: Env): Promise<Record<string, number>> {
	const row = await env.DB.prepare(
		"SELECT (SELECT COUNT(*) FROM sources) AS sources, (SELECT COUNT(*) FROM facts) AS facts, " +
			"(SELECT COUNT(*) FROM facts WHERE status = 'checked') AS checked, (SELECT COUNT(*) FROM facts WHERE status = 'proposed') AS proposed, " +
			"(SELECT COUNT(*) FROM facts WHERE status = 'contested') AS contested, (SELECT COUNT(*) FROM books WHERE folded_into IS NULL AND part_of IS NULL) AS books, " +
			"(SELECT COUNT(*) FROM media) AS media, (SELECT COUNT(*) FROM inquiries WHERE state = 'open') AS inquiries",
	).first<Record<string, number>>();
	return row ?? {};
}

export async function lastBrief(env: Env, lane: Lane): Promise<string> {
	const row = await env.DB.prepare("SELECT at FROM events WHERE lane = ? AND action = 'brief' ORDER BY seq DESC LIMIT 1")
		.bind(lane.name)
		.first<{ at: string }>();
	return row?.at ?? "";
}

/** One line appended to other tools' replies when something addressed to this lane arrived since its last brief. */
export async function notices(env: Env, lane: Lane): Promise<string> {
	if (lane.scope === "reader") return "";
	const fresh = (
		await env.DB.prepare(`SELECT id,kind,from_lane FROM requests
		WHERE status='open' AND from_lane<>? AND (to_lane=? OR to_lane='anyone' OR substr(to_lane,1,4)='not:')
		AND json_extract(data,'$.created') > COALESCE((SELECT at FROM events WHERE lane=? AND action='brief' ORDER BY seq DESC LIMIT 1),'') ORDER BY id`)
			.bind(lane.name, lane.name, lane.name)
			.all<{ id: string; kind: string; from_lane: string }>()
	).results;
	if (!fresh.length) return "";
	return `NOTICE: ${fresh.length} request(s) arrived since your last brief: ${fresh.map((r) => `${r.id} (${r.kind}, from ${r.from_lane})`).join(", ")}. Read them with read.`;
}

/** Named in every brief, because a client may keep the list it was given when it first connected. */
export const TOOLS = ["brief", "guide", "search", "read", "compare", "history", "capture", "file", "media", "review", "inquire", "request", "subscribe"];

export async function brief(env: Env, lane: Lane): Promise<string> {
	const since = lastBrief(env, lane);
	const [c, lanes, requests, answered, work] = await Promise.all([
		counts(env),
		env.DB.prepare("SELECT name, family, scope, last_seen FROM lanes ORDER BY name").all<{
			name: string;
			family: string;
			scope: string;
			last_seen: string | null;
		}>(),
		openRequests(env),
		since.then((at) =>
			env.DB.prepare("SELECT id, kind, accepted_by FROM requests WHERE from_lane = ? AND status = 'done' AND json_extract(data, '$.finished') > ? ORDER BY id")
				.bind(lane.name, at)
				.all<{ id: string; kind: string; accepted_by: string }>(),
		),
		lane.scope === "reader" ? [] : whatNeedsDoing(env, lane),
	]);
	const recent = new Date(Date.now() - 15 * 60_000).toISOString();
	const may = {
		reader: "read books, facts and tables, and ask for research with request",
		researcher: "read, capture, file, review and take requests",
		owner: "everything, including purging sources and changing inquiries",
	}[lane.scope];
	const lines = [
		`STATUS: the library holds ${c.sources} sources, ${c.facts} facts (${c.checked} checked, ${c.proposed} proposed, ${c.contested} contested), ${c.books} books and ${c.inquiries} open inquiries${c.media ? `, and ${c.media} pictures, documents and other media` : ""}. Today is ${today()}.`,
		`YOU ARE: lane ${lane.name}, family ${lane.family}, a ${lane.scope}: you may ${may}.`,
		`READING ROOM: ${env.ORIGIN} is where people read the books, with their pictures, and where the owner adds files. Give them the address of what you made: ${env.ORIGIN}/b/B0001 for a book, ${env.ORIGIN}/media/M0001 for a picture.`,
		`LANES: ${lanes.results.map((l) => `${l.name} (${l.family}${l.scope === "researcher" ? "" : `, ${l.scope}`}${l.last_seen && l.last_seen > recent && l.name !== lane.name ? ", here now" : ""})`).join(", ")}`,
		`TOOLS: ${TOOLS.join(", ")}. If your client does not offer one of these it is holding an older list: reconnect this server before you look for a way round it.`,
		"NOTICES:",
	];
	const mine = requests.filter((r) => addressedTo(r, lane));
	const taken = requests.filter((r) => r.accepted_by === lane.name && r.status === "accepted");
	for (const r of taken)
		lines.push(`  ${r.id} [${r.kind}] you accepted this and it is not finished: ${String(json<RequestData>(r.data, {}).what ?? "").slice(0, 100)}`);
	for (const r of mine.filter((r) => r.accepted_by !== lane.name)) {
		const state = r.status === "accepted" && r.accepted_until && r.accepted_until > new Date().toISOString() ? `taken by ${r.accepted_by}` : "open";
		if (lane.scope === "reader" || state !== "open") continue;
		lines.push(
			`  ${r.id} [${r.kind}, ${state}] from ${r.from_lane}: ${String(json<RequestData>(r.data, {}).what ?? "").slice(0, 100)}  (read it in full with read)`,
		);
	}
	for (const r of answered.results) lines.push(`  ${r.id} [${r.kind}] which you asked for was finished by ${r.accepted_by}: read the result with read`);
	if (lines.at(-1) === "NOTICES:") lines.push("  none");

	lines.push(...work);
	await logEvent(env, lane, "brief", lane.name, {});
	lines.push("", HANDBOOK["brief.md"] ?? "");
	return lines.join("\n");
}

async function whatNeedsDoing(env: Env, lane: Lane): Promise<string[]> {
	const hasReturn =
		"EXISTS (SELECT 1 FROM json_each(facts.data,'$.verdicts') v WHERE json_extract(v.value,'$.verdict') NOT IN ('supported','could_not_check'))";
	const some = (sql: string, ...binds: string[]) =>
		env.DB.prepare(sql)
			.bind(...binds)
			.all<{ id: string; total: number }>()
			.then((found) => found.results);
	const [toReview, back, stale, filed, arrivals, paused, bare] = await Promise.all([
		some(`SELECT id,count(*) OVER() AS total FROM facts WHERE status='proposed' AND NOT ${hasReturn} ORDER BY id LIMIT 12`),
		some(`SELECT id,count(*) OVER() AS total FROM facts WHERE status='proposed' AND family=? AND ${hasReturn} ORDER BY id LIMIT 12`, lane.family),
		some("SELECT id,count(*) OVER() AS total FROM facts WHERE status IN ('checked','contested') AND review_by<? ORDER BY id LIMIT 12", today()),
		env.DB.prepare(
			"SELECT id,family,kind,edition,json_object('needs_revision',json_extract(data,'$.needs_revision'),'closed',json_extract(data,'$.closed') IS NOT NULL,'result',json_extract(data,'$.result.result'),'reviewed',json_extract(data,'$.result.edition')) AS summary FROM books WHERE folded_into IS NULL",
		).all<{ id: string; family: string; kind: string; edition: number; summary: string }>(),
		some(
			"SELECT id, count(*) OVER() AS total FROM sources WHERE json_extract(data, '$.arrival') IS NOT NULL AND json_extract(data, '$.dismissed') IS NULL AND status = 'read' ORDER BY id DESC LIMIT 12",
		),
		some("SELECT id, count(*) OVER() AS total FROM subscriptions WHERE status = 'paused' AND misses >= 5 LIMIT 12"),
		some(
			"SELECT id, count(*) OVER() AS total FROM media WHERE description = '' AND NOT EXISTS (SELECT 1 FROM media_text t WHERE t.id = media.id) ORDER BY id LIMIT 12",
		),
	]);
	const books = filed.results.map((b) => ({
		...b,
		d: json<{ needs_revision?: BookData["needs_revision"]; closed?: number; result?: string; reviewed?: number }>(b.summary, {}),
	}));
	const flagged = books.filter((b) => b.d.needs_revision);
	// A book returned by its reviewer needs work until its author revises it into a later edition.
	const judged = books.filter(
		(b) => b.family === lane.family && !b.d.closed && ["revise", "unreliable"].includes(b.d.result ?? "") && !((b.d.reviewed ?? b.edition) < b.edition),
	);
	const total = (list: Array<{ total?: number }>): number => list[0]?.total ?? list.length;
	const show = (list: Array<{ id: string; total?: number }>): string =>
		list
			.slice(0, 12)
			.map((f) => f.id)
			.join(" ") + (total(list) > 12 ? " …" : "");
	return [
		"WHAT NEEDS DOING:",
		`  ${total(back)} of your family's facts were returned by a reviewer and need correcting: ${show(back)}`,
		`  ${judged.length} of your family's books were reviewed and need work: ${judged.map((b) => `${b.id} (${b.d.result})`).join(" ")}`,
		`  ${total(toReview)} proposed facts await review (start a fresh reviewer agent now; any family may review): ${show(toReview)}`,
		`  ${flagged.length} books have chapters that need revision: ${show(flagged)}`,
		`  ${total(stale)} facts are past their review date: ${show(stale)}`,
		`  ${total(arrivals)} arrivals from subscriptions are unread: ${show(arrivals)}`,
		...(paused.length ? [`  ${total(paused)} subscriptions stopped loading and were paused: ${show(paused)}`] : []),
		...(bare.length
			? [`  ${total(bare)} media have no description, so search finds them only by title (read each, then describe it with media): ${show(bare)}`]
			: []),
	];
}

// --- read

export interface ReadArgs {
	around?: string;
	occurrence?: number;
	ids?: string[];
	review_notes?: boolean;
	evidence?: boolean;
	id?: string;
	list?: "facts" | "sources" | "books" | "media" | "requests" | "notes" | "inquiries" | "lanes";
	specimen?: boolean;
	chapter?: string;
	abstract?: boolean;
	edition?: number;
	lane?: string;
	status?: string;
	returned?: boolean;
	book?: string;
	subject?: string;
	batch?: string;
	kind?: string;
	collection?: string;
	tag?: string;
	limit?: number;
	offset?: number;
}

/** The picture that goes with a record's text, for an agent that can look at it. */
export const readPicture = (env: Env, args: ReadArgs): Promise<{ data: string; mimeType: string } | null> =>
	args.id && !args.list && /^M\d{4,}$/.test(args.id.trim()) ? pictureFor(env, args.id.trim()) : Promise.resolve(null);

export async function read(env: Env, lane: Lane, args: ReadArgs): Promise<string> {
	if (args.occurrence !== undefined && !args.around) return refuse("occurrence needs an exact source fragment in around");
	if (args.around !== undefined) {
		if (!args.id?.startsWith("S") || args.ids || args.list || args.chapter || args.evidence || args.abstract)
			return refuse("around needs one stored source ID");
		need(lane, "researcher", "owner");
	}
	if (args.ids) {
		if (args.id || args.list || args.chapter || args.evidence) return refuse("choose a fact ID batch or one record/list");
		return readFacts(env, lane, [...new Set(args.ids)]);
	}
	if (args.evidence && (!args.id?.startsWith("B") || !args.chapter || args.abstract || args.list)) return refuse("evidence needs a book ID and chapter");
	if (args.list) return list(env, lane, args);
	const id = (args.id ?? "").trim();
	if (!/^[SFBIRNM]\d{4,}$/.test(id)) return refuse("read needs id (such as B0001, F0012, S0003, M0001, I0001, R0002, N0001) or list");
	// A later page of a chapter's evidence. Its text came with the first, and is not sent again.
	if (args.evidence && args.offset) {
		const { named, ids } = await citedIn(env, id, args.chapter!, args.edition);
		if (args.offset >= ids.length) return refuse(`the chapter cites ${ids.length} facts; offset ${args.offset} is past its end`);
		return `${named}: ${await evidencePage(env, lane, ids, args.offset)}\nThe chapter's text is on the first page: leave offset out to read it.`;
	}
	let text: string;
	// Asked for beside the record, which may be refused before they come. A fact brings its own, and a note has none.
	const left = "FN".includes(id[0]!) ? Promise.resolve([]) : notesOn(env, id);
	left.catch(() => undefined);
	switch (id[0]) {
		case "S": {
			if (lane.scope === "reader") {
				const s = await getSource(env, id);
				if (!s) return refuse(`no source ${id}`);
				return `${s.id}  ${s.title}\naddress: ${s.url}\ncaptured ${s.captured}; witness: ${s.witness}${s.specimen ? "; specimen" : ""}\nA reader's key is given facts and books, not the stored text of sources.`;
			}
			text = await readSource(env, lane, id, args);
			break;
		}
		case "F":
			return readFact(env, lane, id);
		case "B": {
			text = await readBook(env, id, args);
			if (args.evidence) {
				const marker = `\n## ${args.chapter}\n`;
				const body = text.slice(text.lastIndexOf(marker) + marker.length);
				const ids = [...footnotes(body)];
				if (ids.length) text += `\n\n${await evidencePage(env, lane, ids, 0)}`;
			}
			break;
		}
		case "I":
			text = await readInquiry(env, id);
			break;
		case "M":
			text = await readMedia(env, lane, id, args.offset);
			break;
		case "R":
			text = await readRequest(env, id);
			break;
		default: {
			const note = await env.DB.prepare("SELECT * FROM notes WHERE id = ?")
				.bind(id)
				.first<{ id: string; on_id: string | null; lane: string; date: string; text: string }>();
			if (!note) return refuse(`no note ${id}`);
			return `${note.id}${note.on_id ? ` on ${note.on_id}` : ""} (${note.lane}, ${note.date})\n${note.text}`;
		}
	}
	const notes = await left;
	return notes.length ? `${text}\n\nNotes left on ${id}:\n${notes.join("\n")}` : text;
}

const EVIDENCE = 8;

async function evidencePage(env: Env, lane: Lane, ids: string[], offset: number): Promise<string> {
	const page = ids.slice(offset, offset + EVIDENCE);
	const more = offset + page.length < ids.length ? `\nContinue with evidence:true, the same edition and chapter, offset:${offset + page.length}.` : "";
	return `Cited facts and evidence in passage order (${offset + 1} to ${offset + page.length} of ${ids.length}):\n${await readFacts(env, lane, page)}${more}`;
}

async function list(env: Env, lane: Lane, args: ReadArgs): Promise<string> {
	const limit = Math.min(args.limit ?? 100, 300);
	const offset = args.offset ?? 0;
	/** A page of a list, which says how to go on when there may be more. */
	const listed = (lines: string[], what: string): string =>
		[
			...lines,
			lines.length === limit
				? `${limit} ${what}; pass offset:${offset + limit} for more`
				: lines.length || offset
					? `${lines.length} ${what}`
					: `no ${what.split(",")[0]}`,
		].join("\n");
	switch (args.list) {
		case "facts":
			return listFacts(env, args);
		case "books":
			return listBooks(env, { kind: args.kind, lane: args.lane });
		case "media":
			return listMedia(env, { kind: args.kind, collection: args.collection, tag: args.tag, limit, offset });
		case "sources": {
			const where: string[] = ["status != 'purged'"];
			const binds: unknown[] = [];
			if (args.lane) {
				where.push("lane = ?");
				binds.push(args.lane);
			}
			if (args.status) {
				where.push("status = ?");
				binds.push(args.status);
			}
			if (args.kind === "specimen") where.push("specimen = 1");
			if (args.kind === "image") where.push("media = 'image'");
			if (lane.scope === "reader") where.push("specimen = 0");
			const rows = await env.DB.prepare(
				`SELECT id, title, witness, status, specimen, media, captured FROM sources WHERE ${where.join(" AND ")} ORDER BY id LIMIT ? OFFSET ?`,
			)
				.bind(...binds, limit, offset)
				.all<SourceRow>();
			const lines = rows.results.map(
				(s) =>
					`${s.id} [${s.status}, witness: ${s.witness}${s.specimen ? ", specimen" : ""}${s.media === "image" ? ", image" : ""}, ${s.captured}] ${String(s.title).slice(0, 110)}`,
			);
			lines.push(`${rows.results.length} sources shown${rows.results.length === limit ? "; pass offset for more" : ""}`);
			return lines.join("\n");
		}
		case "notes": {
			const rows = await env.DB.prepare("SELECT id, on_id, lane, date, text FROM notes ORDER BY id DESC LIMIT ? OFFSET ?")
				.bind(limit, offset)
				.all<{ id: string; on_id: string | null; lane: string; date: string; text: string }>();
			return (
				rows.results.map((n) => `${n.id} [${n.on_id ? `on ${n.on_id}` : "general"}, ${n.lane}, ${n.date}] ${String(n.text).slice(0, 140)}`).join("\n") ||
				"no notes"
			);
		}
		case "requests": {
			const rows = await env.DB.prepare(
				"SELECT id, kind, status, from_lane, to_lane, substr(json_extract(data, '$.what'), 1, 110) AS what FROM requests ORDER BY id DESC LIMIT ? OFFSET ?",
			)
				.bind(limit, offset)
				.all<RequestRow & { what: string | null }>();
			return listed(
				rows.results.map((r) => `${r.id} [${r.kind}, ${r.status}] ${r.from_lane} -> ${r.to_lane}: ${r.what ?? ""}`),
				"requests, newest first",
			);
		}
		case "inquiries": {
			const rows = await env.DB.prepare(
				"SELECT id, state, sittings, budget, substr(json_extract(statement, '$.objective'), 1, 140) AS objective FROM inquiries ORDER BY id LIMIT ? OFFSET ?",
			)
				.bind(limit, offset)
				.all<InquiryRow & { objective: string | null }>();
			return listed(
				rows.results.map((i) => `${i.id} [${i.state}, sitting ${i.sittings} of ${i.budget}] ${i.objective ?? ""}`),
				"inquiries",
			);
		}
		default: {
			const rows = await env.DB.prepare("SELECT name, family, scope, capabilities, last_seen FROM lanes ORDER BY name").all<
				Lane & { capabilities: string | null; last_seen: string | null }
			>();
			return rows.results
				.map(
					(l) =>
						`${l.name} (${l.family}, ${l.scope}) last seen ${l.last_seen ?? "never"}${l.capabilities && l.capabilities !== "[]" ? `; can: ${json<string[]>(l.capabilities, []).join(", ")}` : ""}`,
				)
				.join("\n");
		}
	}
}

// --- history

export async function history(env: Env, lane: Lane, args: { ref?: string; since?: string; lane?: string; limit?: number }): Promise<string> {
	need(lane, "reader", "researcher", "owner");
	const limit = Math.min(args.limit ?? 60, 300);
	const lines: string[] = [];
	if (args.ref?.startsWith("B")) {
		const editions = await env.DB.prepare("SELECT edition, lane, date, note, size FROM book_text WHERE book_id = ? ORDER BY edition")
			.bind(args.ref)
			.all<{ edition: number; lane: string; date: string; note: string | null; size: number }>();
		for (const e of editions.results) lines.push(`edition ${e.edition}: ${e.date} ${e.lane}, ${e.note ?? ""} (${e.size} characters)`);
		if (editions.results.length) lines.push("Read an earlier edition with read, id and edition.", "");
	}
	if (args.ref?.startsWith("F")) {
		const fact = await env.DB.prepare("SELECT data, status FROM facts WHERE id = ?").bind(args.ref).first<{ data: string; status: string }>();
		for (const v of json<FactData>(fact?.data, {}).verdicts ?? []) {
			lines.push(`${v.date} ${v.lane}: ${v.verdict ?? (v.challenge ? `challenge, ${v.challenge}` : `retired as ${v.retired}`)}${v.note ? `: ${v.note}` : ""}`);
		}
		if (lines.length) lines.push("");
	}
	const where: string[] = ["action != 'brief'"];
	const binds: unknown[] = [];
	if (args.ref) {
		where.push("ref = ?");
		binds.push(args.ref);
	}
	if (args.since) {
		where.push("at >= ?");
		binds.push(args.since);
	}
	if (args.lane) {
		where.push("lane = ?");
		binds.push(args.lane);
	}
	const rows = await env.DB.prepare(`SELECT at, lane, action, ref, detail FROM events WHERE ${where.join(" AND ")} ORDER BY seq DESC LIMIT ?`)
		.bind(...binds, limit)
		.all<{ at: string; lane: string; action: string; ref: string; detail: string | null }>();
	for (const e of rows.results.reverse()) {
		const detail = e.detail && e.detail !== "{}" ? ` ${String(e.detail).slice(0, 160)}` : "";
		lines.push(`${String(e.at).slice(0, 16).replace("T", " ")} ${e.lane} ${e.action} ${e.ref}${detail}`);
	}
	if (!lines.length) return "nothing recorded";
	if (rows.results.length === limit) lines.push(`(the ${limit} most recent; pass since or limit for more)`);
	return lines.join("\n");
}
