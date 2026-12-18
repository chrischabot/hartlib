import { type Env, type Lane, logEvent, need, refuse, unindexing } from "./core";
import { unindexSemantic } from "./meaning";

/**
 * The owner takes back work that should never have been filed, such as a debugging session
 * that wrote its findings into the library. Withdrawing an inquiry removes it with its books,
 * the notes on them, and the facts and sources filed for it that nothing else uses. Withdrawing
 * a book removes that book and what was filed only for it. Unlike retiring and purging, nothing
 * stays behind but one event saying what was removed and why.
 */
export async function withdraw(env: Env, lane: Lane, args: { id: string; why?: string; dry_run?: boolean }): Promise<string> {
	need(lane, "owner");
	const id = args.id.trim().toUpperCase();
	if (!args.why?.trim()) refuse("withdraw needs why: the reason this was never meant to be in the library");
	const db = env.DB;

	let inquiry: { id: string; opened: string } | null = null;
	type Book = { id: string; lane: string; date: string; inquiry: string | null };
	let books: Book[];
	if (/^I\d{4,}$/.test(id)) {
		inquiry = await db.prepare("SELECT id, opened FROM inquiries WHERE id = ?").bind(id).first();
		if (!inquiry) return refuse(`no inquiry ${id}`);
		books = (await db.prepare("SELECT id, lane, date, inquiry FROM books WHERE inquiry = ?").bind(id).all<Book>()).results;
	} else if (/^B\d{4,}$/.test(id)) {
		const book = await db.prepare("SELECT id, lane, date, inquiry FROM books WHERE id = ?").bind(id).first<Book>();
		if (!book) return refuse(`no book ${id}`);
		books = [book];
	} else return refuse("withdraw takes an inquiry (I0001) or a book (B0001)");

	const bookIds = books.map((b) => b.id);
	const holds = (_ids: string[]) => "SELECT value FROM json_each(?)";
	const list = (ids: string[]) => JSON.stringify(ids);
	if (bookIds.length) {
		const parts = (
			await db
				.prepare(`SELECT id FROM books WHERE part_of IN (${holds(bookIds)}) AND id NOT IN (${holds(bookIds)})`)
				.bind(list(bookIds), list(bookIds))
				.all<{ id: string }>()
		).results;
		if (parts.length) refuse(`${parts.map((p) => p.id).join(" ")} are parts of what you would withdraw; detach or withdraw them first`);
	}

	if (bookIds.length > 10) refuse(`${id} holds ${bookIds.length} books; withdraw is for stray work, so withdraw books one at a time or fold them instead`);

	// Facts cited in the withdrawn books' current editions, filed by the same lane since the work began. Facts filed but never cited stay.
	const since = inquiry?.opened ?? books.map((b) => b.date).sort()[0];
	const lanes = [...new Set(books.map((b) => b.lane))];
	const texts = bookIds.length
		? (
				await db
					.prepare(`SELECT t.text FROM book_text t JOIN books b ON b.id = t.book_id AND b.edition = t.edition WHERE t.book_id IN (${holds(bookIds)})`)
					.bind(list(bookIds))
					.all<{ text: string }>()
			).results
		: [];
	const cited = [...new Set(texts.flatMap((t) => [...t.text.matchAll(/\bF\d{4,}\b/g)].map((m) => m[0])))];
	const factIds = cited;
	const candidates = factIds.length
		? (
				await db
					.prepare(`SELECT id, evidence FROM facts WHERE id IN (${holds(factIds)}) AND lane IN (${holds(lanes)}) AND date >= ?`)
					.bind(list(factIds), list(lanes), since)
					.all<{ id: string; evidence: string }>()
			).results
		: [];
	const ids = candidates.map((c) => c.id);
	// Kept: facts another book's current text cites (looked up in the search index, which holds current chapters), or another fact derives from.
	const citedElsewhere = async (refs: string[]) => {
		const found = new Set<string>();
		for (let i = 0; i < refs.length; i += 50) {
			const slice = refs.slice(i, i + 50);
			const rows = await db.batch(
				slice.map((r) =>
					db
						.prepare(`SELECT ? AS id FROM search_idx WHERE search_idx MATCH ? AND kind = 'book' AND ref NOT IN (${holds(bookIds)}) LIMIT 1`)
						.bind(r, `body:"${r}"`, list(bookIds)),
				),
			);
			rows.forEach((res) => {
				for (const row of (res.results ?? []) as Array<{ id: string }>) found.add(row.id);
			});
		}
		return found;
	};
	const derivations = ids.length
		? (
				await db
					.prepare(`SELECT id, evidence FROM facts WHERE evidence LIKE '%"derivation"%' AND id NOT IN (${holds(ids)})`)
					.bind(list(ids))
					.all<{ id: string; evidence: string }>()
			).results
		: [];
	const kept = await citedElsewhere(ids);
	for (const f of ids) if (derivations.some((d) => d.evidence.includes(f))) kept.add(f);
	const facts = ids.filter((f) => !kept.has(f));

	// Sources the withdrawn facts rest on, captured for this work, that no other fact or book uses.
	const sourceIds = new Set<string>();
	for (const f of candidates.filter((c) => facts.includes(c.id))) for (const m of f.evidence.matchAll(/\bS\d{4,}\b/g)) sourceIds.add(m[0]);
	const sourceRows = sourceIds.size
		? (
				await db
					.prepare(
						`SELECT s.id, s.blob_key FROM sources s WHERE s.id IN (${holds([])}) AND s.lane IN (${holds(lanes)}) AND substr(s.captured, 1, 10) >= ?
		 AND NOT EXISTS (SELECT 1 FROM facts f WHERE f.id NOT IN (${holds(facts)}) AND f.evidence LIKE '%' || s.id || '%')`,
					)
					.bind(list([...sourceIds]), list(lanes), since, list(facts))
					.all<{ id: string; blob_key: string | null }>()
			).results
		: [];
	const sourceCited = await citedElsewhere(sourceRows.map((r) => r.id));
	const sources = sourceRows.filter((r) => !sourceCited.has(r.id));

	const notes = (
		await db
			.prepare(`SELECT id FROM notes WHERE on_id IN (${holds([])})`)
			.bind(list([...(inquiry ? [inquiry.id] : []), ...bookIds]))
			.all<{ id: string }>()
	).results.map((n) => n.id);
	const removed = [...(inquiry ? [inquiry.id] : []), ...bookIds, ...notes, ...facts, ...sources.map((s) => s.id)];
	const summary = `${inquiry ? `inquiry ${inquiry.id}, ` : ""}books ${bookIds.join(" ") || "none"}, notes ${notes.join(" ") || "none"}, facts ${facts.join(" ") || "none"}, sources ${sources.map((s) => s.id).join(" ") || "none"}`;
	if (args.dry_run) return `would withdraw ${summary}`;

	const refs = holds(removed);
	await db.batch([
		...unindexing(env, removed),
		...(bookIds.length
			? [
					db.prepare(`DELETE FROM marks WHERE book IN (${holds(bookIds)})`).bind(list(bookIds)),
					db.prepare(`DELETE FROM attachments WHERE book IN (${holds(bookIds)})`).bind(list(bookIds)),
					db.prepare(`DELETE FROM book_pieces WHERE book_id IN (${holds(bookIds)})`).bind(list(bookIds)),
					db.prepare(`DELETE FROM book_text WHERE book_id IN (${holds(bookIds)})`).bind(list(bookIds)),
					db.prepare(`DELETE FROM books WHERE id IN (${holds(bookIds)})`).bind(list(bookIds)),
				]
			: []),
		...(notes.length ? [db.prepare(`DELETE FROM notes WHERE id IN (${holds(notes)})`).bind(list(notes))] : []),
		...(facts.length ? [db.prepare(`DELETE FROM facts WHERE id IN (${holds(facts)})`).bind(list(facts))] : []),
		...(sources.length
			? [
					db.prepare(`DELETE FROM source_text WHERE id IN (${holds(sources.map((s) => s.id))})`).bind(list(sources.map((s) => s.id))),
					db.prepare(`DELETE FROM sources WHERE id IN (${holds(sources.map((s) => s.id))})`).bind(list(sources.map((s) => s.id))),
				]
			: []),
		...(inquiry
			? [db.prepare("DELETE FROM subscriptions WHERE inquiry = ?").bind(inquiry.id), db.prepare("DELETE FROM inquiries WHERE id = ?").bind(inquiry.id)]
			: []),
		db.prepare(`DELETE FROM events WHERE ref IN (${refs})`).bind(list(removed)),
	]);
	await Promise.all(sources.filter((s) => s.blob_key).map((s) => env.BLOBS.delete(s.blob_key!).catch(() => undefined)));
	const left = await unindexSemantic(env, [...bookIds.map((b) => `book-${b}`), ...facts.map((f) => `fact-${f}`), ...sources.map((s) => `source-${s.id}`)]);
	await logEvent(env, lane, "withdraw", id, { why: args.why, removed });
	return `withdrew ${summary}${left.length ? `; still in the index by meaning, because it could not be reached: ${left.join(" ")}` : ""}`;
}
