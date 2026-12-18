// What each tool takes, in the words an agent reads. Made once: building them for every call took a millisecond of the five
// that a call has. The file tool's own are in filing.ts.
import { z } from "zod";
import { batch, idempotency, loose } from "./inputs";

const MEDIA_ID = /^M\d{4,}$/;

export const INPUTS = {
	brief: z.object({}),
	guide: z.object({ name: z.string().optional().describe("Skill, reference path, 'rules', 'brief' or 'instructions'. Omit for the list.") }),
	search: z.object({
		query: z.string().min(2).describe("Words a book on the subject would use. Quote a phrase to keep it whole."),
		kinds: z
			.array(z.enum(["book", "fact", "media", "source", "specimen"]))
			.optional()
			.describe("Limit to these kinds."),
		subject: z.string().optional().describe("Limit facts to this product or entity, as named in the library."),
		limit: z.number().int().min(1).max(50).optional(),
	}),
	read: z.object({
		id: z.string().optional().describe("The record's id."),
		ids: z
			.array(z.string().regex(/^F\d{4,}$/))
			.min(1)
			.max(25)
			.optional()
			.describe("Read these facts together with their supporting evidence. Send the next batch after the response."),
		review_notes: z.boolean().optional().describe("Include full edition review notes on a chapter read."),
		evidence: z
			.boolean()
			.optional()
			.describe("Read a chapter alongside its cited facts and exact evidence, eight facts per page. Use edition and offset for continuation."),
		list: z
			.enum(["facts", "sources", "books", "media", "requests", "notes", "inquiries", "lanes"])
			.optional()
			.describe("List records of this kind instead of reading one."),
		abstract: z.boolean().optional().describe("For a book: the abstract and the chapter list only."),
		chapter: z.string().optional().describe("For a book: one chapter, by its heading."),
		edition: z.number().int().optional().describe("For a book: an earlier edition."),
		specimen: z.boolean().optional().describe("For a source that is a specimen: confirm you are reading it as an object of study."),
		around: z
			.string()
			.min(3)
			.max(2000)
			.optional()
			.describe(
				"For a stored source: return an exact quotation fragment with up to 800 surrounding characters on each side. Include original spacing and punctuation.",
			),
		occurrence: z.number().int().positive().optional().describe("Which non-overlapping occurrence of around to inspect, starting at 1."),
		lane: z.string().optional().describe("List filter: records filed by this lane."),
		status: z.string().optional().describe("List filter: proposed, checked, contested or retired for facts; read or suspicious for sources."),
		returned: z.boolean().optional().describe("List filter for facts: only those a reviewer returned."),
		book: z.string().optional().describe("List filter for facts: only those cited in this book."),
		subject: z.string().optional().describe("List filter for facts: this product or entity."),
		batch: z.string().optional().describe("List filter for facts: those filed under this batch name."),
		kind: z
			.string()
			.optional()
			.describe(
				"List filter: report, study, brief or decision for books; specimen or image for sources; image, document, presentation, spreadsheet, video, audio or other for media.",
			),
		collection: z.string().optional().describe("List filter for media: this collection."),
		tag: z.string().optional().describe("List filter for media: this tag."),
		limit: z.number().int().min(1).max(300).optional(),
		offset: z.number().int().min(0).optional(),
	}),
	compare: z.object({
		keys: z.array(z.string()).optional().describe("Attribute keys, such as machinery.browser or pricing.plan. Omit for all."),
		products: z.array(z.string()).optional().describe("Products, as named in the library. Omit for all."),
		as_of: z.iso.date().optional().describe("Effective date for comparison values, YYYY-MM-DD (defaults to today). Review status is current."),
		include_proposed: z.boolean().optional().describe("Include facts not yet checked, marked with ?."),
	}),
	history: z.object({
		ref: z.string().optional().describe("A record id."),
		since: z.string().optional().describe("An ISO date or time; changes from then on."),
		lane: z.string().optional(),
		limit: z.number().int().min(1).max(300).optional(),
	}),
	capture: z.object({
		url: z.string().describe("The address the content came from."),
		title: z.string().describe("A title a later reader can recognise it by."),
		why: z.string().describe("Why it is worth keeping, in a line."),
		rating: z.number().int().min(1).max(5).describe("1 to 5: how much weight the source can bear."),
		read_via: z
			.enum(["library_copy", "own_browser", "repository", "summary_tool", "snippet"])
			.optional()
			.describe("How the content was read. A summary or a snippet is not a source."),
		specimen: z.boolean().optional().describe("True for text written to instruct a model: a prompt, a skill file, an agent's rules."),
		again: z.boolean().optional().describe("Store a new dated copy of an address already held."),
		thin: z.boolean().optional().describe("The page really is shorter than 200 characters."),
		text: z.string().optional().describe("The page's text as you read it in your own browser, unedited."),
		describe: z.string().optional().describe("For an image: what is visibly in it, with on-screen text transcribed exactly."),
		upload: z.boolean().optional().describe("Ask for an address to send a file to."),
		upload_id: z.string().optional().describe("Finish an upload started earlier."),
		idempotency_key: idempotency,
	}),
	media: z.object({
		action: z.enum(["upload", "update", "attach", "detach", "delete"]),
		id: z.string().regex(MEDIA_ID).optional(),
		ids: z.array(z.string().regex(MEDIA_ID)).min(1).max(50).optional().describe("For attach and detach: several at once."),
		items: z
			.array(
				z.object({
					id: z.string().regex(MEDIA_ID),
					title: z.string().optional(),
					describe: z.string().optional(),
					collection: z.string().optional(),
					tags: z.array(z.string()).max(20).optional(),
				}),
			)
			.min(1)
			.max(50)
			.optional()
			.describe("For update: several items, each with what is to change. Each is changed or refused on its own."),
		title: z.string().optional().describe("A name a person would look for it by. Without one, the file's name."),
		describe: z.string().optional().describe("What it shows or holds, so that search can find it."),
		collection: z.string().optional().describe("The body of work it belongs to, such as a game or a product. Use a name already in use if one fits."),
		tags: z.array(z.string()).max(20).optional().describe("Short words to gather it by, such as a character or a place. They replace the tags it has."),
		book: z.string().optional(),
		chapter: z.string().optional().describe("The chapter's heading; for a book in parts, 'Part title / Chapter'."),
		caption: z.string().optional().describe("What it is there to show on this page."),
		idempotency_key: idempotency,
	}),
	review: z.object({
		fact: z.string().optional(),
		verdict: z.string().optional(),
		note: z.string().optional(),
		challenge: z.enum(["counter_evidence", "nothing_found"]).optional(),
		counter: z.array(z.string()).optional().describe("Facts you filed for what you found."),
		retire: z.enum(["superseded", "redundant", "refuted"]).optional(),
		successors: z.array(z.string()).optional().describe("The facts that replace a superseded one."),
		verdicts: z
			.union([
				z.array(z.object({ fact: z.string(), verdict: z.string(), note: z.string().optional(), counter: z.array(z.string()).optional() })).max(40),
				z.string(),
			])
			.optional(),
		book: z.string().optional(),
		passage: z.string().optional(),
		related_fact: z
			.string()
			.regex(/^F\d{4,}$/)
			.optional()
			.describe("On a book passage finding: index all places citing this fact in the reviewed edition."),
		edition: z.number().int().positive().optional().describe("The book edition inspected. A changed edition requires reviewing the changes."),
		result: z.enum(["pass", "revise", "unreliable"]).optional(),
		close: z.boolean().optional(),
		fold: z.string().optional().describe("With book: the id of an old correction or report whose substance is now in book."),
		unfold: z.boolean().optional().describe("With book and fold: make the folded book visible again."),
		source: z.string().optional(),
		why: z.string().optional(),
		suspicious: z.boolean().optional(),
		rating: z.number().int().min(1).max(5).optional(),
		description: z.enum(["supported", "altered"]).optional(),
		dismiss: z.boolean().optional(),
		purge: z.boolean().optional(),
		withdraw: z.string().optional().describe("Owner only: an inquiry or book id to delete with what was filed only for it."),
		dry_run: z.boolean().optional().describe("With withdraw: list what would be removed and change nothing."),
		batch,
		idempotency_key: idempotency,
	}),
	inquire: z.object({
		id: z.string().optional(),
		statement: loose.optional(),
		notebook: z.string().optional(),
		end_sitting: z.boolean().optional(),
		state: z.enum(["open", "answered", "parked"]).optional(),
		budget: z.number().int().optional().describe("Owner only: a new budget of sittings."),
		idempotency_key: idempotency,
	}),
	request: z.object({
		action: z.enum(["new", "list", "accept", "progress", "done", "decline", "cancel"]),
		id: z.string().optional(),
		to: z.string().optional(),
		kind: z.string().optional(),
		what: z.string().optional(),
		why: z.string().optional(),
		done_when: z.string().optional(),
		refs: z.array(z.string()).optional(),
		note: z.string().optional(),
		all: z.boolean().optional().describe("With list: include finished requests."),
		idempotency_key: idempotency,
	}),
	subscribe: z.object({
		action: z.enum(["list", "add", "change", "pause", "resume", "remove"]),
		id: z.string().optional(),
		url: z.string().optional(),
		title: z.string().optional(),
		inquiry: z.string().optional(),
		every_hours: z.number().int().min(6).optional(),
	}),
};
