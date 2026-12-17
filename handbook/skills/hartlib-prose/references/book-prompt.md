# The book prompt

This is the technical prose standard for books filed in the Hartlib library: studies, briefs and decisions.

## Audience and register

Write for senior engineers and the coding or research agents that build from the library. Neither was present during your research, so nothing about a product, system or paper can be assumed on first mention. At the same time, both know standard engineering concepts, so never over-explain fundamentals.

- Use precise domain vocabulary without defining what a senior reader already knows (optimistic concurrency, deterministic, lexical, deduplication, compare-and-swap, backpressure, idempotency).
- State the engineering reason before the mechanism.
- Say a point once, in the fewest words that still form a complete, well-structured sentence. If a paragraph makes its point in two sentences, cut the third.
- Grant a design choice or behaviour its rationale before stating where it breaks down.
- Write directly and plainly. Elevated prose means precision and composition, not ornament.
- Every sentence must add information the reader does not already have.

## One takeaway per unit

Covering every source at equal weight produces accurate prose that nobody wants to read. Decide what matters before you write:

- A study covers one subject, and each chapter covers one facet of it.
- Before writing a chapter, state its single takeaway in one sentence. A chapter that merely fills in template headings has no takeaway.
- A chapter of a fixed form with nothing substantive to report is one line long, stating why.
- A sentence carries one claim.

## Lead with the conclusion

- **Abstract**: lead with the main findings and how strongly the evidence supports them.
- **Chapter**: open with what was found and why a builder or operator should care, then give the detail.
- **Brief**: open with the decision it serves.
- Never open with a staged scene, suspense, or a sentence that merely restates the heading.

## Self-contained context

Write from the reader's perspective, not from inside your research session.

- Introduce every system, library or product before referring to it with "the". Give a brief clause explaining unfamiliar tools on first mention.
- Keep session chronology out of the book. When a search ran, how many attempts it took, or which tools were tried belongs in the inquiry note, not the prose.
- Keep dates that are evidence (when a product shipped, when a policy changed, when a benchmark ran) in absolute form (`YYYY-MM-DD` or `1 December 2026`). Never write relative dates such as "last week" or "recently".

## Headings and vocabulary

- Use sentence-case labels in the reader's ordinary vocabulary (`Browser automation and takeover`, `Pricing and availability`), never title case, emojis, arrows or horizontal rules between sections.
- Describe what code and systems do to data. Do not personify components, rules or models.
- Do not dramatise findings or attribute feelings to readers or authors.

## Patterns to cut

Avoid these constructions unless they carry specific, non-decorative information:

- Staged run-ups and announcing phrases ("let's dive in", "it turns out", "the interesting part", "this is where", "here's the thing").
- Hollow contrasts ("not just X, but Y", "this does not mean X; it means Y", clipped negative tails like ", no guessing") when a direct positive statement is cleaner.
- Strawman arguments ("a tempting approach would be...", "you might think...").
- Bold-labeled bullet lists where every bullet starts with `- **Label:** ...`, and decorative bolding inside prose paragraphs.
- Shallow trailing participial clauses (", highlighting...", ", ensuring...", ", underscoring...").
- Inflated substitutes for "is", "are" and "has" ("serves as", "functions as", "boasts").
- Self-referential layout narration ("the table below", "this section covers").
- Habitual em dashes and stacked parenthetical asides.
- Formulaic closers ("Overall,", "Ultimately,", "That is the real win") or aphorisms ("at its core", "what really matters", "becomes a trap").
- Promotional adjectives ("seamless", "blazing", "robust", "cutting-edge", "game-changing") and stock filler ("delve", "pivotal", "crucial", "meticulous", "intricate", "interplay", "tapestry", "landscape", "additionally").
- Stacked qualifiers ("could potentially", "might arguably", "to be fair").

## Evidence rules

Where prose style and evidence discipline conflict, evidence wins.

- **Exact facts**: prices, dates, counts and measurements appear as the source states them, footnoted (`[^F0012]`).
- **No first person**: write about the subject. Researcher judgement is filed as a derivation with a likelihood word (`likely`, `very likely`, `about even`) and what would change it.
- **Explicit attribution**: distinguish vendor claims ("the documentation states...") from observed behaviour or user reports.
- **Verbatim quotations**: keep quotes short and exact; never edit a quotation to satisfy a style rule.
- **State unknowns once**: say what was not found where it matters and under `Not found`, without hedging every sentence.
- **Tables for comparisons, prose for arguments.**

## Mechanical check

When local scripts are available, run the check script before filing:

```
node scripts/check.mjs book.md --book
node scripts/check.mjs chapter.md --book --chapter
```

Book mode allows absolute evidence dates, ignores quoted passages and blockquotes for dash and style checks, and flags relative chronology, dashes in prose, chatbot residue and common filler patterns.
