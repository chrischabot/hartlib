// Nested arguments an agent sends inside a tool call. The tools accept any object there, so that a host which
// sends JSON text instead can be served, and these schemas then say what is wrong with one in words.
import { z } from "zod";
import { refuse } from "./core";
import type { Evidence, FactTerms, Statement } from "./records";

/** A field an agent may leave out or send as null, which mean the same. */
const maybe = <T extends z.ZodType>(type: T) => type.nullish().transform((value) => value ?? undefined);
const text = maybe(z.string());

const quotation = z.looseObject({ source: text, quote: text, origin: text });
export const evidenceInput = z.looseObject({
	kind: text,
	source: text,
	quote: text,
	origin: text,
	more: maybe(z.array(quotation)),
	facts: maybe(z.array(z.string())),
	searched: text,
	method: text,
	date: text,
});

export const factInput = z.looseObject({
	text,
	label: text,
	attribution: text,
	evidence: maybe(evidenceInput),
	subject: text,
	key: text,
	value: z.unknown().optional(),
	review_by: text,
	capability: text,
	step: text,
	valid_from: text,
	valid_to: text,
	replaces_comparison: text,
	likelihood: text,
	would_change: text,
});
export interface FactInput extends FactTerms {
	text?: string;
	label?: string;
	attribution?: string;
	evidence?: Evidence;
	subject?: string;
	key?: string;
	value?: unknown;
	review_by?: string;
}

export const verdictInput = z.object({ fact: z.string(), verdict: z.string(), note: text, counter: maybe(z.array(z.string())) });

/** budget is left open because inquire refuses a wrong one with advice. */
export const statementInput = z.looseObject({ objective: text, decision: text, stop: text, seeds: maybe(z.array(z.string())), budget: z.unknown().optional() });
export interface StatementInput extends Statement {
	budget?: unknown;
}

/** A nested argument may arrive as an object or as the JSON text of one; some hosts send the latter. */
export function parsed<T extends z.ZodType>(value: unknown, name: string, shape: T): z.output<T> {
	let given = value;
	if (typeof value === "string") {
		try {
			given = JSON.parse(value);
		} catch {
			return refuse(`${name} is not valid JSON`);
		}
	}
	const result = shape.safeParse(given);
	if (result.success) return result.data;
	const [issue] = result.error.issues;
	return refuse(`${[name, ...issue!.path].join(".")} is not what the library expects: ${issue!.message}`);
}

/** Any object, or the JSON text of one. parsed says what is wrong with it. */
export const loose = z.union([z.record(z.string(), z.unknown()), z.string()]);

export const idempotency = z
	.string()
	.max(120)
	.optional()
	.describe("A key of your choosing. A repeated call with the same key returns the first result and changes nothing.");
export const batch = z.string().max(80).optional().describe("A name for this piece of work, so its records can be found together.");
