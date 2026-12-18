// The file tool: one entrance for facts, evidence, books, chapters, parts and notes, told apart by what.
import { z } from "zod";
import { fileBook, reviseBook } from "./books";
import { type Env, type Lane, Refusal, refuse, severally } from "./core";
import { fileNote } from "./desk";
import { addEvidence, fileFact, Quoted } from "./facts";
import { batch, evidenceInput, factInput, idempotency, loose, parsed } from "./inputs";
import { attachPart } from "./volumes";

export const fileInput = z.object({
	what: z.enum(["fact", "facts", "evidence", "book", "chapter", "part", "note"]),
	fact: loose.optional().describe("For what:fact, the fact. For what:evidence, the id of the fact receiving evidence (as {fact, evidence})."),
	facts: z.union([z.array(z.record(z.string(), z.unknown())).max(25), z.string()]).optional(),
	evidence: loose.optional(),
	kind: z.enum(["report", "study", "brief", "decision"]).optional(),
	title: z.string().optional(),
	text: z.string().optional().describe("The book, the chapter or the note."),
	inquiry: z.string().optional().describe("The inquiry a new book belongs to."),
	corrects: z.string().optional().describe("Retired: a correction is a revision of the book it corrects (what:'chapter')."),
	book: z.string().optional(),
	chapter: z.string().optional().describe("The chapter's heading, without the ##."),
	base_edition: z.number().int().optional().describe("The edition you read before revising."),
	dropped_reason: z.string().optional().describe("Why footnotes present in the chapter are gone from your revision."),
	new_chapter: z.boolean().optional().describe("Add a chapter the book does not have yet."),
	after: z.string().optional().describe("For a chapter: place it after this chapter ('' for first). Given without text, the chapter is moved unchanged."),
	remove: z.boolean().optional().describe("For a chapter: take it out of the book (its footnotes need dropped_reason). The old edition keeps it."),
	note: z.string().optional().describe("For a chapter revision: what changed and why. It is shown with the edition."),
	part: z.string().optional().describe("For what:part, the book that becomes a part of book."),
	position: z.number().int().positive().optional().describe("For what:part, its place among the parts."),
	detach: z.boolean().optional().describe("For what:part, make the part a book of its own again."),
	on: z.string().optional().describe("For a note: the record it is about."),
	batch,
	idempotency_key: idempotency,
});

export async function fileRecord(env: Env, lane: Lane, ctx: ExecutionContext, args: z.output<typeof fileInput>): Promise<string> {
	switch (args.what) {
		case "fact":
			return fileFact(env, lane, parsed(args.fact, "fact", factInput), args.batch, ctx);
		case "facts": {
			const list = parsed(args.facts, "facts", z.array(z.unknown()));
			if (!list.length) return refuse("facts is a list of facts");
			const quoted = new Quoted(env);
			let filed = 0;
			const lines = await severally(list, 4, async (item, i) => {
				try {
					const said = await fileFact(env, lane, parsed(item, "fact", factInput), args.batch, ctx, quoted);
					filed++;
					return said;
				} catch (error) {
					if (!(error instanceof Refusal)) throw error;
					return `REFUSED (item ${i + 1}, "${String((item as { text?: unknown } | null)?.text ?? "").slice(0, 60)}"): ${error.message}`;
				}
			});
			lines.push(`${filed} of ${list.length} filed`);
			return lines.join("\n");
		}
		case "evidence": {
			const direct = typeof args.fact === "string" && /^F\d+$/.test(args.fact) ? args.fact : undefined;
			const wrapped = direct ? undefined : parsed(args.fact ?? {}, "fact", z.looseObject({ fact: z.string().optional(), evidence: z.unknown().optional() }));
			const target = direct ?? wrapped?.fact;
			const given = args.evidence ?? wrapped?.evidence;
			const evidence = given === undefined ? undefined : parsed(given, "evidence", evidenceInput);
			if (!target || !evidence) return refuse("evidence needs fact (the id) and evidence");
			return addEvidence(env, lane, target, evidence);
		}
		case "book":
			return fileBook(
				env,
				lane,
				{ kind: args.kind ?? "", title: args.title ?? "", text: args.text ?? "", inquiry: args.inquiry, corrects: args.corrects },
				ctx,
			);
		case "chapter":
			return reviseBook(
				env,
				lane,
				{
					book: args.book ?? "",
					chapter: args.chapter ?? "",
					text: args.text ?? "",
					base_edition: args.base_edition as number,
					dropped_reason: args.dropped_reason,
					new_chapter: args.new_chapter,
					note: args.note,
					after: args.after,
					remove: args.remove,
				},
				ctx,
			);
		case "part":
			return attachPart(env, lane, { book: args.book ?? "", part: args.part ?? "", position: args.position, detach: args.detach, title: args.title });
		default:
			return fileNote(env, lane, { text: args.text ?? "", on: args.on });
	}
}
