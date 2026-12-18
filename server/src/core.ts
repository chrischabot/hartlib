// Shared types and the small operations everything else uses: lanes, ids, the event log, refusals.
import type { ReadDesk } from "./read-desk";
import { now, sha256 } from "./text";

export interface Env {
	DB: D1Database;
	READ_DESK: DurableObjectNamespace<ReadDesk>;
	BLOBS: R2Bucket;
	SEARCH?: AiSearchInstance;
	/** Makes the smaller copies of pictures. Without it, or past its monthly allowance, a picture is shown as it was sent. */
	IMAGES?: ImagesBinding;
	OAUTH_KV: KVNamespace;
	ORIGIN: string;
	SESSION_SECRET?: string;
	/** The reading room's static files: the client script, fonts and icons. */
	ASSETS: Fetcher;
	/** Google sign-in for the reading room. Without them, a lane key signs in. */
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
	/** Who may read: "address:lane" pairs separated by commas. */
	READERS?: string;
}

// The parts of the AI Search instance binding this Worker uses.
interface AiSearchInstance {
	search(input: { query: string; ai_search_options?: Record<string, unknown> }): Promise<{
		chunks?: Array<{ score: number; text: string; item: { key: string } }>;
	}>;
	items: {
		upload(name: string, content: string | Blob): Promise<unknown>;
		delete?(name: string): Promise<unknown>;
	};
}

export type Scope = "reader" | "researcher" | "owner";
export interface Lane {
	name: string;
	family: string;
	scope: Scope;
}

/** A rule of the library was broken. The message tells the caller what to do instead. */
export class Refusal extends Error {}
/** A declared function, so that the compiler knows nothing after it runs: `if (!book) refuse(...)` leaves book present. */
export function refuse(message: string): never {
	throw new Refusal(message);
}

/** What D1 says when it has more to do than it can, or was restarted for that reason. It passes in seconds. */
export const isBusy = (error: unknown): boolean =>
	/overload|CPU time limit|was reset|reset because|connection lost|too many (requests|resources)/i.test(String(error));

export const need = (lane: Lane, ...scopes: Scope[]): void => {
	if (!scopes.includes(lane.scope)) {
		refuse(`a ${lane.scope}'s key cannot do this; it needs ${scopes.join(" or ")}`);
	}
};

export const json = <T>(text: string | null | undefined, fallback: T): T => {
	if (!text) return fallback;
	try {
		return JSON.parse(text) as T;
	} catch {
		return fallback;
	}
};

export async function nextId(env: Env, prefix: string): Promise<string> {
	const row = await env.DB.prepare("UPDATE counters SET value = value + 1 WHERE name = ? RETURNING value").bind(prefix).first<{ value: number }>();
	if (!row) throw new Error(`no counter ${prefix}`);
	return `${prefix}${String(row.value).padStart(4, "0")}`;
}

export const eventOf = (env: Env, lane: Lane | string, action: string, ref: string, detail: unknown = {}): D1PreparedStatement =>
	env.DB.prepare("INSERT INTO events (at, lane, action, ref, detail) VALUES (?, ?, ?, ?, ?)").bind(
		now(),
		typeof lane === "string" ? lane : lane.name,
		action,
		ref,
		JSON.stringify(detail),
	);

export async function logEvent(env: Env, lane: Lane | string, action: string, ref: string, detail: unknown = {}): Promise<void> {
	await eventOf(env, lane, action, ref, detail).run();
}

export async function laneForKey(env: Env, key: string): Promise<Lane | null> {
	const row = await env.DB.prepare("SELECT name, family, scope, last_seen FROM lanes WHERE key_hash = ?")
		.bind(await sha256(key))
		.first<Lane & { last_seen: string | null }>();
	if (!row) return null;
	if (!row.last_seen || Date.parse(row.last_seen) < Date.now() - 60_000)
		await env.DB.prepare("UPDATE lanes SET last_seen = ? WHERE name = ?").bind(now(), row.name).run();
	return { name: row.name, family: row.family, scope: row.scope };
}

/** A lane by name, for a caller already identified by an OAuth grant. */
export async function laneNamed(env: Env, name: string, seen = true): Promise<Lane | null> {
	const row = await env.DB.prepare("SELECT name, family, scope, last_seen FROM lanes WHERE name = ?").bind(name).first<Lane & { last_seen: string | null }>();
	if (row && seen && (!row.last_seen || Date.parse(row.last_seen) < Date.now() - 60_000))
		await env.DB.prepare("UPDATE lanes SET last_seen = ? WHERE name = ?").bind(now(), row.name).run();
	return row ? { name: row.name, family: row.family, scope: row.scope } : null;
}

/** The lane a key belongs to, without recording that it was here. */
export async function peekLane(env: Env, key: string): Promise<Lane | null> {
	return env.DB.prepare("SELECT name, family, scope FROM lanes WHERE key_hash = ?")
		.bind(await sha256(key))
		.first<Lane>();
}

// --- full-text index

/** An entry is found through search_rows, because the index can only be asked for words or for a row. */
export function indexing(env: Env, kind: string, ref: string, part: string, title: string, body: string): D1PreparedStatement[] {
	return [
		env.DB.prepare("DELETE FROM search_idx WHERE rowid = (SELECT row FROM search_rows WHERE ref = ? AND part = ?)").bind(ref, part),
		// The next row is taken from both tables: while a new version of the Worker is rolled out, the old one still writes to the index alone.
		env.DB.prepare(
			"INSERT OR IGNORE INTO search_rows (row, ref, part) SELECT MAX(COALESCE((SELECT MAX(row) FROM search_rows), 0), COALESCE((SELECT MAX(rowid) FROM search_idx), 0)) + 1, ?, ?",
		).bind(ref, part),
		env.DB.prepare(
			"INSERT INTO search_idx (rowid, kind, ref, part, title, body) SELECT row, ?, ref, part, ?, ? FROM search_rows WHERE ref = ? AND part = ?",
		).bind(kind, title, body.slice(0, 400_000), ref, part),
	];
}

/** Takes every entry of these records out of the index. */
export function unindexing(env: Env, refs: string[]): D1PreparedStatement[] {
	const list = JSON.stringify(refs);
	return [
		env.DB.prepare("DELETE FROM search_idx WHERE rowid IN (SELECT row FROM search_rows WHERE ref IN (SELECT value FROM json_each(?)))").bind(list),
		env.DB.prepare("DELETE FROM search_rows WHERE ref IN (SELECT value FROM json_each(?))").bind(list),
	];
}

export async function indexText(env: Env, kind: string, ref: string, part: string, title: string, body: string): Promise<void> {
	await env.DB.batch(indexing(env, kind, ref, part, title, body));
}

export async function unindex(env: Env, ref: string): Promise<void> {
	await env.DB.batch(unindexing(env, [ref]));
}

/** Semantic index, best effort: the catalogue is the record, this is a rebuildable view of it. */
export function indexSemantic(env: Env, ctx: ExecutionContext | undefined, name: string, content: string): void {
	if (!env.SEARCH || !content.trim()) return;
	const work = env.SEARCH.items.upload(name, content.slice(0, 3_500_000)).catch(() => undefined);
	if (ctx) ctx.waitUntil(work);
}

/** Takes entries out of the semantic index, and returns the names of those it could not. */
export async function unindexSemantic(env: Env, names: string[]): Promise<string[]> {
	const removed = await Promise.allSettled(names.map((name) => env.SEARCH?.items.delete?.(name)));
	return names.filter((_, i) => removed[i]!.status === "rejected");
}

// --- idempotency

export async function once<T>(env: Env, lane: Lane, key: string | undefined, work: () => Promise<T>): Promise<T> {
	if (!key) return work();
	const seen = await env.DB.prepare("SELECT result FROM idempotency WHERE lane = ? AND key = ?").bind(lane.name, key).first<{ result: string }>();
	if (seen) return JSON.parse(seen.result) as T;
	const result = await work();
	await env.DB.prepare("INSERT OR IGNORE INTO idempotency (lane, key, result, at) VALUES (?, ?, ?, ?)")
		.bind(lane.name, key, JSON.stringify(result), now())
		.run();
	return result;
}
