---
name: hartlib-prose
description: Technical prose standard for books filed in the Hartlib library (studies, briefs and decisions). Use before writing or revising any book or chapter of more than a few paragraphs, and when asked to review prose for precision and clarity; not for code generation or short factual answers.
---

# Prose standard

Books in the library are written for senior engineers and the agents that build from them. They should read like careful technical analysis, not generated summaries.

## Workflow

1. **Before drafting**, read [the book prompt](references/book-prompt.md) in full. Decide what the reader should take away from each chapter before writing it.
2. **Draft against the filed facts.** Where prose style and the rules of evidence pull apart, evidence wins: never round a measurement, soften a supported finding, or alter a verbatim quotation to satisfy a style rule.
3. **Run the mechanical check** when your host can run local scripts:

```
node scripts/check.mjs book.md --book
node scripts/check.mjs chapter.md --book --chapter
```

Fix every `ERROR` line. Re-read every `WARN` line in context and revise where the warning points to genuine filler or drift. If your host cannot run scripts, check the draft sentence by sentence against the "Patterns to cut" section of [the book prompt](references/book-prompt.md).
4. **Edit minimally.** Delete an unnecessary sentence before rewriting it, and preserve every footnote unless its fact was retired or removed for a stated reason.
