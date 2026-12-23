// The index by meaning, which is a service of its own (AI Search): asked, filled and emptied. The catalogue is the
// record, and this a view of it that can be built again. It holds what the library wrote and the owner's media. Sources are
// found by their words alone: until 23 December 2026 they were in here too, where they were two thirds of what it cost to
// fill and 86 in 100 of the passages it answered with, though a search lists them last.
import { type Env, severally } from "./core";
import { splitChapters } from "./text";

type Index = NonNullable<Env["SEARCH"]>;

/** Past this, what the words found is answered without it. Of fifteen questions on 18 December 2026 the slowest took 2.4 seconds. */
const PATIENCE_MS = 2500;
/** What the service takes as one item. */
const ITEM = 3_500_000;

/**
 * The index's own order is kept. Its reranker was measured on 18 December 2026: it added two seconds, and for plain
 * questions such as "how a sword is found" it threw away all twenty passages that were found.
 */
const HOW = { reranking: { enabled: false }, query_rewrite: { enabled: false } };

/** The kinds of record it holds. */
export const HELD: readonly string[] = ["book", "fact", "media"];

/**
 * An item is named for its kind and record, so a span of names is a span of kinds. What else lies in the span is for the
 * caller to leave out. A span is always given: without one, sources that had been deleted still took up places, and a
 * question got 2 passages where with one it got 10.
 */
function spanOf(kinds: string[]): { filters: { filename: { $gte: string; $lt: string } } } {
	const named = HELD.filter((kind) => kinds.includes(kind));
	const wanted = (named.length ? named : [...HELD]).sort();
	return { filters: { filename: { $gte: `${wanted[0]}-`, $lt: `${wanted.at(-1)}.` } } };
}

/** The passages nearest a question in meaning, best first, from these kinds of record or from all that it holds. */
export async function byMeaning(index: Index, query: string, kinds: string[] = []): ReturnType<Index["search"]> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("the index by meaning did not answer in time")), PATIENCE_MS);
	});
	const retrieval = { retrieval_type: "hybrid", max_num_results: 20, ...spanOf(kinds) };
	try {
		return await Promise.race([index.search({ query, ai_search_options: { ...HOW, retrieval } }), late]);
	} finally {
		clearTimeout(timer);
	}
}

export interface Item {
	name: string;
	content: string;
}

/** The service takes only so many requests in a moment. One it turns away is made again, later each time. */
async function patiently(work: () => Promise<unknown>, pause: number): Promise<void> {
	for (let tries = 1; ; tries++) {
		try {
			await work();
			return;
		} catch (error) {
			if (tries === 5 || !/rate limit|too many/i.test(String(error))) throw error;
			await new Promise((resolve) => setTimeout(resolve, pause * 2 ** (tries - 1) * (0.75 + Math.random() / 2)));
		}
	}
}

export const sendItem = (index: Index, { name, content }: Item, pause = 1000): Promise<void> =>
	patiently(() => index.items.upload(name, content.slice(0, ITEM)), pause);
/** How many items are on their way at once. */
export const SENDING = 4;

/** Best effort: a search by words finds the record all the same. */
export function indexSemantic(env: Env, ctx: ExecutionContext | undefined, items: Item[]): void {
	const { SEARCH } = env;
	if (!SEARCH) return;
	const work = severally(
		items.filter(({ content }) => content.trim()),
		SENDING,
		(item) => sendItem(SEARCH, item).catch((error) => console.error("index by meaning", item.name, error)),
	);
	if (ctx) ctx.waitUntil(work);
}

/** Takes items out, each given as its name without the ending, such as fact-F0012 or book-B0001 for all its chapters. Returns those it could not. */
export async function unindexSemantic(env: Env, names: string[]): Promise<string[]> {
	const { items } = env.SEARCH ?? {};
	if (!items) return [];
	const clear = async (name: string): Promise<void> => {
		// The service deletes by an id of its own, which only its list tells.
		const found: string[] = [];
		for (let page = 1; ; page++) {
			const { result } = await items.list({ search: `${name}.`, per_page: 50, page });
			found.push(...result.filter(({ key }) => key.startsWith(`${name}.`)).map(({ id }) => id));
			if (result.length < 50) break;
		}
		await severally(found, SENDING, (id) => patiently(() => items.delete(id), 1000));
	};
	const left = await severally(names, SENDING, (name) =>
		clear(name).then(
			() => [],
			() => [name],
		),
	);
	return left.flat();
}

/** Takes out some of the sources it was given before 23 December 2026. Says how many went, whether to ask again, and what went wrong. */
export async function unindexSources({ items }: Index, count: number): Promise<{ removed: number; more: boolean; error?: string }> {
	const per_page = Math.min(count, 50);
	const { result } = await items.list({ search: "source-", per_page, page: 1 });
	const found = result.filter(({ key }) => key.startsWith("source-"));
	let error: string | undefined;
	const gone = await severally(found, SENDING, ({ id, key }) =>
		patiently(() => items.delete(id), 1000).then(
			() => 1,
			(reason) => {
				error = `${key}: ${String(reason).slice(0, 200)}`;
				return 0;
			},
		),
	);
	const removed = gone.reduce<number>((sum, one) => sum + one, 0);
	// What could not be removed is listed first again, so a slice that removed nothing is the last.
	return { removed, more: removed > 0 && result.length === per_page, error };
}

/** A chapter's item: a heading may hold any character, and a name may not. */
export function chapterItem(book: string, chapter: string): string {
	let hash = 0x811c9dc5;
	for (const c of new TextEncoder().encode(chapter)) hash = Math.imul(hash ^ c, 0x01000193) >>> 0;
	return `book-${book}.${hash.toString(16).padStart(8, "0")}`;
}

/** A book by its chapters, or by the one that changed, so that a revision is not a reason to read the whole book again. */
export const bookItems = (book: { id: string; title: string; kind: string }, text: string, only?: string): Item[] =>
	[...splitChapters(text)]
		.filter(([chapter, body]) => (only === undefined || chapter === only) && body.trim())
		.map(([chapter, body]) => ({
			name: `${chapterItem(book.id, chapter)}.md`,
			content: `# ${book.title}: ${chapter}\n\nBook ${book.id} (${book.kind}).\n\n${body}`,
		}));
