// Reviewing a book: a passage that fails, a result for the whole of it, and the author's closing note.
import { getBook } from "./books";
import { type Env, json, type Lane, need, refuse } from "./core";
import { bookText } from "./editions";
import type { BookData, PassageReview } from "./records";
import { splitChapters, today } from "./text";

export interface ReviewBookArgs {
	related_fact?: string;
	edition?: number;
	book: string;
	passage?: string;
	verdict?: string;
	note?: string;
	result?: string;
	close?: boolean;
}

export async function reviewBook(env: Env, lane: Lane, args: ReviewBookArgs): Promise<string> {
	need(lane, "researcher", "owner");
	const book = await getBook(env, args.book);
	if (!book) return refuse(`no book ${args.book}`);
	if (args.edition !== undefined && args.edition !== book.edition)
		refuse(`you reviewed edition ${args.edition}; ${book.id} is now at edition ${book.edition}. Read the changed passages before recording a verdict`);
	const data = json<BookData>(book.data, {});

	if (args.close) {
		if ((data.results?.length ?? (data.result ? 1 : 0)) < 2) refuse("a book is closed after its second independent review");
		if (!args.note) refuse("closing a book needs note: what was corrected, what was retired, and what gap remains");
		data.closed = { lane: lane.name, note: args.note, date: today(), edition: book.edition };
		await saveReview("close-book", {});
		return `${book.id}: closing note recorded at edition ${book.edition}`;
	}
	if (args.result) {
		if (!["pass", "revise", "unreliable"].includes(args.result)) refuse("result is pass, revise or unreliable");
		const earlier = data.results ?? (data.result ? [data.result] : []);
		if (earlier.length >= 2) {
			refuse(
				`${book.id} has had its two reviews (${earlier.map((r) => `${r.result} at edition ${r.edition}`).join(", ")}). There is no third: the author closes it out`,
			);
		}
		data.result = { lane: lane.name, result: args.result, edition: book.edition, note: args.note, date: today() };
		data.results = [...earlier, data.result];
	} else if (args.passage && args.note) {
		let occurrences: PassageReview["occurrences"];
		if (args.related_fact) {
			const chapters = splitChapters(await bookText(env, book.id, book.edition));
			occurrences = [...chapters]
				.map(([chapter, body]) => ({
					chapter,
					lines: body.split("\n").flatMap((line, i) => (line.includes(`[^${args.related_fact}]`) ? [i + 1] : [])),
				}))
				.filter((location) => location.lines.length);
			if (!occurrences.length) refuse(`${args.related_fact} has no cited locations in edition ${book.edition}`);
		}
		data.passage_reviews = [
			...(data.passage_reviews ?? []),
			{
				lane: lane.name,
				edition: book.edition,
				passage: args.passage,
				related_fact: args.related_fact,
				occurrences,
				verdict: args.verdict ?? "fails",
				note: args.note,
				date: today(),
			},
		];
	} else {
		refuse("review a book with passage and note for one failing passage, or result for the whole book");
	}
	await saveReview(args.result ? "book-result" : "review-passage", { result: args.result, edition: book.edition });
	return `${book.id}: recorded`;

	async function saveReview(action: string, detail: Record<string, unknown>) {
		const [, update] = await env.DB.batch([
			env.DB.prepare("INSERT INTO events (at,lane,action,ref,detail) SELECT ?,?,?,id,? FROM books WHERE id=? AND edition=? AND data=?").bind(
				new Date().toISOString(),
				lane.name,
				action,
				JSON.stringify(detail),
				args.book,
				book!.edition,
				book!.data,
			),
			env.DB.prepare("UPDATE books SET data=? WHERE id=? AND edition=? AND data=?").bind(JSON.stringify(data), args.book, book!.edition, book!.data),
		]);
		if (!update!.meta.changes) refuse("the review record changed concurrently; reread it and retry");
	}
}
