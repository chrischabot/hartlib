// The library's own modules, run here against a real local database, bucket and key store, with what the tests need to
// control put in their place: the clock, the network, and the index by meaning, which has no local form.
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, inject, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import type { Env, Lane } from "../../src/core";
import type { FactInput } from "../../src/inputs";
import type { About } from "../../src/media";

export const LANES = {
	claude: { name: "claude", family: "anthropic", scope: "researcher" },
	codex: { name: "codex", family: "openai", scope: "researcher" },
	companion: { name: "companion", family: "reader", scope: "reader" },
	owner: { name: "owner", family: "owner", scope: "owner" },
} satisfies Record<string, Lane> as Record<"claude" | "codex" | "companion" | "owner", Lane>;

/** Stands in for AI Search: keeps what was uploaded, and answers with the names a test gives it. Like the service, it deletes by an id of its own. */
class FakeSearch {
	held = new Map<string, string>();
	answer: string[] | Error = [];
	items = {
		upload: async (name: string, content: string | Blob): Promise<void> => void this.held.set(name, String(content)),
		list: async ({ search, per_page, page }: { search: string; per_page: number; page: number }) => ({
			result: [...this.held.keys()]
				.filter((key) => key.includes(search))
				.slice((page - 1) * per_page, page * per_page)
				.map((key) => ({ id: `id of ${key}`, key })),
		}),
		delete: async (id: string): Promise<void> => {
			if (!this.held.delete(id.replace(/^id of /, ""))) throw new Error(`no such item: ${id}`);
		},
	};
	/** The options of each search, in order. */
	asked: unknown[] = [];
	async search(input?: { ai_search_options?: unknown }): Promise<{ chunks: Array<{ score: number; text: string; item: { key: string } }> }> {
		this.asked.push(input?.ai_search_options);
		if (this.answer instanceof Error) throw this.answer;
		return { chunks: this.answer.map((key) => ({ score: 1, text: this.held.get(key) ?? "", item: { key } })) };
	}
}

type Page = {
	status?: number;
	type?: string;
	body?: string | Uint8Array<ArrayBuffer> | ReadableStream /** Takes the connection and says nothing. */;
	silent?: boolean;
};

/** A library of one test file's own. Its clock starts at noon on 1 December 2026 and moves only when told to. */
export function library() {
	const sent: Array<{ url: string; init?: RequestInit }> = [];
	const web = new Map<string, Page | (() => Page)>();
	const waiting: Promise<unknown>[] = [];
	let dir: string;
	let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
	const it = {
		env: undefined as unknown as Env,
		search: new FakeSearch(),
		/** What the library fetched, in order. */
		sent,
		/** The pages the network holds. Any other address fails to connect. */
		web,
		ctx: { waitUntil: (work: Promise<unknown>) => void waiting.push(work) } as unknown as ExecutionContext,
		settled: async (): Promise<void> => void (await Promise.all(waiting.splice(0))),
		pass: (ms: number): void => void vi.setSystemTime(Date.now() + ms),
		async source(text: string, url = `https://example.com/${crypto.randomUUID()}`): Promise<string> {
			const { capture } = await import("../../src/sources");
			return id(await capture(it.env, LANES.claude, { url, title: "A page", why: "test", rating: 4, text: text.padEnd(210, " .") }, it.ctx));
		},
		async fact(text: string, more: Partial<FactInput> = {}, lane: Lane = LANES.claude): Promise<string> {
			const { fileFact } = await import("../../src/facts");
			const evidence = more.evidence ?? { kind: "quotation", source: await it.source(text), quote: text, origin: "the page" };
			return id(await fileFact(it.env, lane, { text, label: "source_claim", attribution: "the page", ...more, evidence }, undefined, it.ctx));
		},
		async book(title: string, text: string, inquiry?: string, lane: Lane = LANES.claude): Promise<string> {
			const { fileBook } = await import("../../src/books");
			return id(await fileBook(it.env, lane, { kind: "study", title, text: `## Abstract\n\n${title}.\n\n${text}`, inquiry }, it.ctx));
		},
		/** Files a media item as the upload routes do: its bytes are in the bucket before the library is told of it. */
		async media(name: string, content: string | Uint8Array<ArrayBuffer>, about: About = {}, lane: Lane = LANES.owner): Promise<string> {
			const { keepMedia } = await import("../../src/media");
			const { sha256 } = await import("../../src/text");
			const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
			const blob_key = `media/${crypto.randomUUID()}`;
			await it.env.BLOBS.put(blob_key, bytes);
			return (await keepMedia(it.env, lane, { blob_key, sha256: await sha256(bytes.buffer), size: bytes.byteLength, name }, about, it.ctx)).said;
		},
		row: <T>(sql: string, ...binds: unknown[]): Promise<T | null> =>
			it.env.DB.prepare(sql)
				.bind(...binds)
				.first<T>(),
	};

	beforeAll(async () => {
		dir = mkdtempSync(join(tmpdir(), "hartlib-library-"));
		cpSync(inject("emptyLibrary"), dir, { recursive: true });
		proxy = await getPlatformProxy<Env>({ configPath: inject("moduleConfig"), persist: { path: join(dir, "v3") }, envFiles: [] });
		it.env = { ...proxy.env, SEARCH: it.search, ORIGIN: "https://library.test", SESSION_SECRET: "a secret for tests" };
		for (const lane of Object.values(LANES)) {
			await it.env.DB.prepare("INSERT INTO lanes (name, family, scope, key_hash, created) VALUES (?, ?, ?, ?, '2026-12-01')")
				.bind(lane.name, lane.family, lane.scope, `hash of ${lane.name}`)
				.run();
		}
	});
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-01T12:00:00Z") });
		vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
			const url = String(input instanceof Request ? input.url : input);
			sent.push({ url, init });
			const found = web.get(url);
			if (!found) throw new TypeError(`no such host: ${url}`);
			const page = typeof found === "function" ? found() : found;
			if (page.silent) return new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));
			return new Response(page.body ?? "", { status: page.status ?? 200, headers: { "Content-Type": page.type ?? "text/plain" } });
		});
	});
	afterEach(async () => {
		await it.settled();
		vi.unstubAllGlobals();
		vi.useRealTimers();
		sent.length = 0;
		web.clear();
		it.search.answer = [];
	});
	afterAll(async () => {
		await proxy?.dispose();
		rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	});
	return it;
}

/** The first record id in a reply. */
export function id(reply: string): string {
	const found = reply.match(/\b[SFBIRNWM]\d{4,}\b/)?.[0];
	if (!found) throw new Error(`no id in: ${reply}`);
	return found;
}

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;
