// The editions of a book. The current one is kept whole, because every reader asks for it. An earlier one is a list of its
// chapters, each kept once however many editions it stood through.
import { type Env, refuse } from "./core";
import { sha256 } from "./text";

/** A text cut before each chapter's heading, so that joining the pieces gives the text again to the letter. The first is what stands before any chapter, which may be nothing. */
function pieces(text: string): string[] {
	const [before = "", ...chapters] = text.split(/^## /m);
	return [before, ...chapters.map((chapter) => `## ${chapter}`)];
}

export async function bookText(env: Env, id: string, edition: number): Promise<string> {
	const row = await env.DB.prepare("SELECT text, pieces FROM book_text WHERE book_id = ? AND edition = ?")
		.bind(id, edition)
		.first<{ text: string; pieces: string | null }>();
	if (!row) return refuse(`${id} has no edition ${edition}`);
	if (row.pieces === null) return row.text;
	const held = await env.DB.prepare("SELECT sha, text FROM book_pieces WHERE book_id = ? AND sha IN (SELECT value FROM json_each(?))")
		.bind(id, row.pieces)
		.all<{ sha: string; text: string }>();
	const bySha = new Map(held.results.map((piece) => [piece.sha, piece.text]));
	return (JSON.parse(row.pieces) as string[])
		.map((sha) => {
			const text = bySha.get(sha);
			if (text === undefined) throw new Error(`${id} edition ${edition} has lost the piece ${sha}`);
			return text;
		})
		.join("");
}

/** Puts an edition away in pieces. It does nothing to one that is still the current edition. */
export async function puttingAway(env: Env, id: string, edition: number, text: string): Promise<D1PreparedStatement[]> {
	const cut = pieces(text);
	const shas = await Promise.all(cut.map(sha256));
	return [
		...cut.map((piece, i) => env.DB.prepare("INSERT OR IGNORE INTO book_pieces (book_id, sha, text) VALUES (?, ?, ?)").bind(id, shas[i], piece)),
		env.DB.prepare(
			"UPDATE book_text SET text = '', pieces = ?3 WHERE book_id = ?1 AND edition = ?2 AND pieces IS NULL AND edition < (SELECT edition FROM books WHERE id = ?1)",
		).bind(id, edition, JSON.stringify(shas)),
	];
}

/** Puts away the earlier editions that are still whole, some at a time: those an import brought, or that a version before this one wrote. */
export async function putAwayWhole(env: Env, most: number): Promise<number> {
	const whole = await env.DB.prepare(
		"SELECT t.book_id, t.edition, t.text FROM book_text t JOIN books b ON b.id = t.book_id WHERE t.pieces IS NULL AND t.edition < b.edition LIMIT ?",
	)
		.bind(most)
		.all<{ book_id: string; edition: number; text: string }>();
	for (const row of whole.results) await env.DB.batch(await puttingAway(env, row.book_id, row.edition, row.text));
	return whole.results.length;
}
