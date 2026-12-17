---
name: hartlib-keeping
description: How to keep the Hartlib library small and true: merging, superseding and retiring facts and revising flagged chapters. Use when asked to tidy, consolidate, maintain or dream over the library, or when upkeep is listed as due.
---

# Keeping

A library that only grows becomes useless. Keeping is the work of making it smaller and truer: combining what belongs together, replacing what has been superseded, retiring what is redundant, and correcting the books that cited what changed. The aim is a small number of good things to know, a dozen where an unkept library would hold thousands, with the history still underneath for anyone who wants to check.

The library does the housekeeping that needs no judgement every night: it merges duplicate sources, marks facts past their review date as stale, finds facts whose quoted passage has vanished from a newer copy of the same address, flags chapters that cite retired facts, and exports a backup. You do the rest.

## Safeguards

- **One batch.** Choose a batch name at the start of the pass and give it on every `file` and `review` call. The whole batch can then be reverted by name.
- **Nothing is deleted.** Facts are retired with a reason. Sources are never touched. Books change only by new editions, and every edition is kept.
- **Smaller does not mean more certain.** Keeping removes duplicates and what has been superseded. It never retires a fact because it rests on one origin, is unconfirmed, or is a hypothesis; those are often the library's most valuable holdings.
- **Deterministic work first.** Take what the library already flagged before you go looking for more.
- **A second judge.** Before you finish, start a fresh reviewer agent to review a sample of the batch. If the sample is poor, the batch is reverted.
- **Small passes.** A pass that changes a few dozen records can be reviewed. One that changes a thousand cannot.

## The pass

Work from `brief`, which lists what is due, in this order. Start with the arrivals: read each, file what it establishes, and dismiss the rest.

1. **Stale facts.** For each fact past its review date that a book still cites: re-check it. Capture the address again, read the new copy, and either renew the fact with fresh evidence, or retire it as superseded with an end date and file its successor.
2. **Vanished passages.** A fact whose passage is gone from a newer copy of its source is no longer true as of that copy, or the page was reorganised. Find out which, and supersede or re-anchor it.
3. **Duplicates.** Where two facts say the same thing in the same scope, keep the better-worded one, attach the other's evidence to it, and retire the other as redundant. Keep the union of the evidence; a merge must never lose a source.
4. **Redundant facts.** Retire a fact that merely restates one stable source and is cited by no book. The source is still stored and still searchable.
5. **Contradictions.** Two facts with the same subject, scope and period that disagree. Check first whether they really share a scope: a vendor's claim and a user's experience usually do not. If they do, leave both in place and leave a `request` for a challenge; do not pick a winner without new evidence.
6. **Flagged chapters.** For each chapter marked as needing revision, read the history of the fact that changed and revise the chapter under the rules in `hartlib-writing-books`: one chapter, against its current edition, no footnote dropped without a reason.
7. **Abstracts.** An abstract over twelve statements, or one that no longer matches its chapters, is rewritten from the chapters.
8. **Tired chapters.** A chapter revised several times since its last review is read against its facts by a fresh reviewer agent that you start.
9. **Stray fragments.** An old report or correction filed as a book of its own is a fragment of some other book. Revise its substance into the book it belongs to, then fold it away with `review` (`book`, `fold`, `note`). Where a topic is spread over several books that belong together, make them parts of one book (`file what:"part"`).
10. **Open inquiries.** Where an inquiry's facts changed, revise the brief that was drawn from it, which is a book, so that the questions most likely to be asked are already answered. The inquiry's own statement is not yours to change.
11. **Subscriptions.** With `subscribe`, pause a subscription that has brought nothing useful in a month, and say so in your closing note.

12. **Media without a description.** `brief` lists them. Look at each with `read` and describe it with `media`, as `hartlib-research/references/media.md` asks. Do a sitting's worth and say how many are left.

## Judgement calls

- **Superseded or refuted?** If it was true and stopped being true, it is superseded and keeps its dates. If it was never true, it is refuted. Do not merge the two; "what did Muse do in September" is a question the library should still answer.
- **Which wording survives a merge?** The one that reads correctly alone and carries its attribution and scope.
- **When in doubt, do less.** Leaving two similar facts unmerged costs some noise, while a wrong merge loses a fact.

## Close the pass

Leave a short note on the library's keeping (`file what:"note"`), not a book: what the batch changed, by count and with the notable cases named, what you left for others, and what you could not settle. Then ask for the sample review.
