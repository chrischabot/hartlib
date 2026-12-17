// The shapes of the catalogue's JSON columns. They were written by this Worker, or by the import from a folder
// library with older habits, and are read back without a check: so every field may be missing.

/** A passage and the stored source that holds it. */
interface Quotation {
	source?: string;
	quote?: string;
	/** Where the content first came from: two quotations with one origin are one witness. */
	origin?: string;
	added_by?: string;
	date?: string;
}

/** facts.evidence. Which fields matter depends on kind. */
export interface Evidence extends Quotation {
	kind?: string;
	more?: Quotation[];
	/** For a derivation. */
	facts?: string[];
	/** For an absence. */
	searched?: string;
	/** For an observation. */
	method?: string;
}

/** One entry in a fact's record: a verdict, a challenge or a retirement. */
interface Verdict {
	lane: string;
	date: string;
	verdict?: string;
	challenge?: string;
	retired?: string;
	counter?: string[];
	successors?: string[];
	note?: string | null;
}

/** What a fact may say about itself beyond its columns. */
export interface FactTerms {
	capability?: string;
	step?: string;
	valid_from?: string;
	valid_to?: string;
	replaces_comparison?: string;
	likelihood?: string;
	would_change?: string;
}

/** facts.data */
export interface FactData extends FactTerms {
	verdicts?: Verdict[];
	challenge?: string;
	counter?: string[];
	retired_as?: string;
	successors?: string[];
	rests_on?: string;
}

/** sources.data */
export interface SourceData {
	/** The subscription that brought it in. */
	arrival?: string;
	dismissed?: { lane: string; why: string; date: string };
	description_by?: string;
	description_review?: { lane: string; verdict: string; note: string; date: string };
	rating_why?: string;
	suspicious_why?: string;
}

export interface BookReview {
	result: string;
	edition: number;
	lane: string;
	date: string;
	note?: string;
}

export interface PassageReview {
	lane: string;
	edition: number;
	passage: string;
	related_fact?: string;
	occurrences?: Array<{ chapter: string; lines: number[] }>;
	verdict: string;
	note: string;
	date: string;
}

interface Revision {
	edition: number;
	chapter: string;
	lane: string;
	date: string;
	dropped?: string[];
	reason?: string;
	note?: string;
}

/** books.data */
export interface BookData {
	/** The latest review, and all of them; books reviewed before results was kept have only the first. */
	result?: BookReview;
	results?: BookReview[];
	closed?: { lane: string; note: string; date: string; edition?: number };
	/** Chapter title to why it needs work. */
	needs_revision?: Record<string, string>;
	revisions?: Revision[];
	passage_reviews?: PassageReview[];
	folded?: Array<{ book: string; title: string; edition: number; lane: string; date: string; note: string }>;
	corrected_by?: string[];
}

/** inquiries.statement */
export interface Statement {
	objective?: string;
	decision?: string;
	stop?: string;
	seeds?: string[];
	/** The shelf its books stand on in the reading room. */
	shelf?: string;
}

/** requests.data */
export interface RequestData {
	what?: string;
	why?: string;
	done_when?: string;
	refs?: string[];
	notes?: Array<{ lane: string; date: string; note: string }>;
	created?: string;
	result?: string;
	finished?: string;
}
