// Asking the index by meaning, which is a service of its own (AI Search).
import type { Env } from "./core";

type Index = NonNullable<Env["SEARCH"]>;

/** Past this, what the words found is answered without it. */
const PATIENCE_MS = 4000;

/**
 * The index's own order is kept. Its reranker was measured on 18 December 2026: it added two seconds, and for plain
 * questions such as "how a sword is found" it threw away all twenty passages that were found.
 */
const HOW = { retrieval: { retrieval_type: "hybrid", max_num_results: 20 }, reranking: { enabled: false }, query_rewrite: { enabled: false } };

export async function byMeaning(index: Index, query: string): ReturnType<Index["search"]> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new Error("the index by meaning did not answer in time")), PATIENCE_MS);
	});
	try {
		return await Promise.race([index.search({ query, ai_search_options: HOW }), late]);
	} finally {
		clearTimeout(timer);
	}
}
