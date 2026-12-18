// How books are bound together: a correction folded into the book it corrects, and a large book made of parts.
import { getBook, indexBook, partsOf } from "./books";
import { type Env, json, type Lane, logEvent, need, refuse, unindexing } from "./core";
import { bookText } from "./editions";
import { unindexSemantic } from "./meaning";
import type { BookData } from "./records";
import { today } from "./text";

/**
 * Fold a correction that was filed as its own book into the book it corrects, once the correction's substance
 * has been revised into that book. The correction stays in the catalogue, the log and its own editions, and
 * unfold restores it; no listing, shelf or search shows it while it is folded.
 */
export async function foldBook(env: Env, lane: Lane, args: { book: string; fold: string; note?: string; unfold?: boolean }): Promise<string> {
	need(lane, "researcher", "owner");
	const into = await getBook(env, args.book);
	const folded = await getBook(env, args.fold);
	if (!into) return refuse(`no book ${args.book}`);
	if (!folded) return refuse(`no book ${args.fold}`);
	const intoData = json<BookData>(into.data, {});
	if (args.unfold) {
		if (folded.folded_into !== into.id) refuse(`${folded.id} is not folded into ${into.id}`);
		intoData.folded = (intoData.folded ?? []).filter((f) => f.book !== folded.id);
		if (!intoData.folded.length) delete intoData.folded;
		await env.DB.batch([
			env.DB.prepare("UPDATE books SET folded_into = NULL WHERE id = ?").bind(folded.id),
			env.DB.prepare("UPDATE books SET data = ? WHERE id = ?").bind(JSON.stringify(intoData), into.id),
		]);
		await indexBook(env, undefined, folded, await bookText(env, folded.id, folded.edition));
		await logEvent(env, lane, "unfold", folded.id, { from: into.id });
		return `${folded.id} is a book of its own again`;
	}
	if (into.id === folded.id) refuse("a book cannot be folded into itself");
	if (into.folded_into) refuse(`${into.id} was itself folded into ${into.folded_into}; fold into that book`);
	if (folded.folded_into) refuse(`${folded.id} is already folded into ${folded.folded_into}`);
	if (!args.note) refuse("folding needs note: which chapters of the book now carry the folded book's substance, at which edition");
	const waiting = (
		await env.DB.prepare("SELECT id FROM books WHERE folded_into IS NULL AND json_extract(data, '$.corrects') = ?").bind(folded.id).all<{ id: string }>()
	).results;
	if (waiting.length) refuse(`${folded.id} is itself corrected by ${waiting.map((w) => w.id).join(" ")}; fold those first`);

	intoData.folded = [
		...(intoData.folded ?? []),
		{ book: folded.id, title: folded.title, edition: into.edition, lane: lane.name, date: today(), note: args.note },
	];
	if (intoData.corrected_by) {
		intoData.corrected_by = intoData.corrected_by.filter((id) => id !== folded.id);
		if (!intoData.corrected_by.length) delete intoData.corrected_by;
	}
	const [, updated] = await env.DB.batch([
		env.DB.prepare("UPDATE books SET folded_into = ? WHERE id = ? AND folded_into IS NULL").bind(into.id, folded.id),
		env.DB.prepare("UPDATE books SET data = ? WHERE id = ? AND data = ?").bind(JSON.stringify(intoData), into.id, into.data),
	]);
	if (!updated!.meta.changes) {
		await env.DB.prepare("UPDATE books SET folded_into = NULL WHERE id = ?").bind(folded.id).run();
		refuse(`${into.id} changed while folding; retry`);
	}
	await env.DB.batch(unindexing(env, [folded.id]));
	await unindexSemantic(env, [`book-${folded.id}`]);
	await logEvent(env, lane, "fold", folded.id, { into: into.id, edition: into.edition, note: args.note });
	return `${folded.id} folded into ${into.id} (edition ${into.edition}); it no longer appears on any shelf or in search`;
}

/** Make an existing book a part of a larger one, at a position among its parts, or (detach) a book of its own again. */
export async function attachPart(
	env: Env,
	lane: Lane,
	args: { book: string; part: string; position?: number; detach?: boolean; title?: string },
): Promise<string> {
	need(lane, "researcher", "owner");
	const whole = await getBook(env, args.book);
	const part = await getBook(env, args.part);
	if (!whole) return refuse(`no book ${args.book}`);
	if (!part) return refuse(`no book ${args.part}`);
	if (args.detach) {
		if (part.part_of !== whole.id) refuse(`${part.id} is not a part of ${whole.id}`);
		await env.DB.prepare("UPDATE books SET part_of = NULL, position = NULL WHERE id = ?").bind(part.id).run();
		await logEvent(env, lane, "detach", part.id, { from: whole.id });
		return `${part.id} is a book of its own again`;
	}
	if (whole.id === part.id || whole.part_of || whole.folded_into) refuse(`${whole.id} cannot hold parts: a part, a folded book, or the part itself`);
	if (part.folded_into) refuse(`${part.id} is folded into ${part.folded_into}`);
	if ((await partsOf(env, part.id)).length) refuse(`${part.id} has parts of its own; a part cannot`);
	const position =
		args.position ??
		((await env.DB.prepare("SELECT MAX(position) AS p FROM books WHERE part_of = ?").bind(whole.id).first<{ p: number | null }>())?.p ?? 0) + 1;
	// Inside the whole book a part is named for what it covers ("Mail", "Muse"), not as the stand-alone title it had.
	const title = args.title?.trim() || part.title;
	await env.DB.prepare("UPDATE books SET part_of = ?, position = ?, title = ? WHERE id = ?").bind(whole.id, position, title, part.id).run();
	await logEvent(env, lane, "attach", part.id, { to: whole.id, position, title, was: part.title });
	return `${part.id} (${title}) is part ${position} of ${whole.id} (${whole.title})`;
}
