---
name: hartlib-writing-books
description: How to write and revise the books in the Hartlib library: each book one complete volume on its topic (product dossiers, capability studies, technique manuals, market studies, books in parts), briefs and decisions. Use after any piece of research, when a book needs revising or correcting, and when asked for a write-up, a brief or a decision record.
---

# Writing books

Books are how the library is read. A fact answers a narrow question; a book tells a reader what is known about a subject and what follows from it. You write books, and you revise the ones already on the shelves when your research changes what they should say.

**A book is one complete volume on its topic.** Someone who wants to know about personal agents takes down the book on personal agents and finds everything the library knows in it: each agent, what they share, where they differ, how each feature works, their quirks. They should never have to wade through a trail of reports and corrections to assemble the account themselves, and neither should an agent, which will stop at the first fragment it finds and take it for all the library knows. So what you learn goes into the book on its topic, and a correction is a new edition of the book it corrects. There are no reports and no correction books; the server refuses both.

## Who reads what you write

Your book is read first by other agents, who will build on it without seeing your sources, and later by the owner. Write for an intelligent reader who has none of your context. Restate what a thing is when you mention it, and prefer a specific statement to an adjective.

## Which book

| You have | Write |
|---|---|
| finished a piece of research, large or small | revisions to the **book** on its topic, chapter by chapter, each with a note; a new book (a study) only if the library has none on the topic |
| found, or been told by a reviewer, that a book is wrong | a revision of that book's chapter, with a note saying what was wrong |
| a topic too large for one volume | a **book in parts**: its own opening chapters give the whole picture, and each part (one product, one errand) is revised like a book of its own |
| been asked what to build or how | a **brief**, drawn from a book |
| taken a product decision that rests on research | a **decision** |

Before filing a new book, `search` and `read list:"books"`: if a book covers the topic, or a book in parts has a part for it, revise that instead. A new book is right only for a topic the library has no volume on, and then it is written as the complete account, not as the record of one sitting.

The account of a sitting, which used to be a report, goes in a note on the inquiry (`file what:"note" on:"I0001"`): the question, what you did, the venues you searched and those that were closed, what you did not find, sources marked suspicious, the leads not followed, and which chapters of which books you revised. `references/forms.md` gives the form of each book, and [drawing conclusions](references/conclusions.md) covers comparisons, inferences, briefs and decisions.

## The prose standard

Every book is written to the library's prose standard. Before you write a book or a chapter of more than a few paragraphs, load `hartlib-prose` and read its `references/book-prompt.md` in full. It is deliberately not summarised here, because a summary would be followed in place of it. A book that fills in the headings of a form, chapter by chapter, at equal weight, fails that standard however accurate it is: decide what each chapter's reader should take away before you write it.

Where the standard and the rules of evidence pull apart, evidence wins: a book in the library never rounds a result, fills a gap, or presents a detail more favourably than its source, and a quotation is never altered to satisfy a style rule.

## What every book has

- **A header**: title, kind, subjects, the inquiry it belongs to, the date, and the lane that wrote it.
- **An abstract** of at most twelve statements. Most readers read only this before deciding whether to go on. Each statement stands on the facts beneath it.
- **Chapters that can be read alone.** A reader opens one chapter, not the book.
- **Footnotes.** Every statement of fact carries the id of the fact it rests on, written `[^F0012]`. The sentence says what the fact says and no more: keep its likelihood word, its attribution and its scope. "Likely" does not become a flat statement, one merchant's help page does not become "merchants", and "not found in these four pages" does not become "nobody has published". In the trial of this handbook every book was returned for this, while almost every fact beneath them was sound. The rule cuts both ways: a fact that says one tester measured a 40% drop does not become "performance may vary" either. A statement you cannot footnote is either your inference or hypothesis, which you file as a derivation and footnote, or it does not belong.
- **No status of its own.** The library shows beside each footnote whether its fact is proposed, checked or contested, so do not write "all facts are unreviewed" into the prose; it will be out of date the day after. For the same reason a book does not state how many facts were filed or which ids they took, or tell the story of its own revisions ("an earlier edition said…", "this corrects…"): it is the current best account, and its editions keep the history.
- **What is new, up front.** The findings a reader could not get elsewhere (a practitioner's experiment, an undocumented behaviour, a leaked design, a measurement) belong in the abstract and early in their chapter, not below the material everyone already knew. A finding resting on one report is stated with its attribution and its specifics, and the sentence says it is one report and worth verifying: "In a published write-up, one developer reports that X, Y and Z; nobody has repeated the test." Never leave such a finding out because it is unconfirmed; it may be the most valuable thing in the book.
- **Its open questions and tensions.** Where credible sources disagree and nothing resolves it, say so and give both sides. Where a pattern suggests something nobody has tested, state the hypothesis and the test. A book that resolves every tension by omission is tidier and less true.
- **Its unknowns.** Say what was not found and what could not be reached. If a chapter of the form has nothing true to put in it, write one line saying so and why.

Use full sentences and ordinary prose. Tables are for comparisons, and lists are for things that are really enumerable. Use absolute dates.

## Two registers, kept apart

Books about **other products and the market** are evidence-led. Every claim is footnoted, quotations are verbatim, and "not found" is an acceptable finding.

Statements about **the owner's own product** are one of four kinds, and the reader must be able to tell which:

- **Today**: it exists, and someone saw it.
- **Intended**: the owner said so, or a plan says so. Name what says so.
- **Possible**: your own reasoned view of what the product could become, marked as yours.
- **Open**: unknown or undecided.

Never write an Intended or Possible thing in the present tense.

## File as you go

Sources, facts, the inquiry's notebook and chapter revisions are filed as you establish them, because you can be cut off at any moment. Each revision is complete in itself, so a book is never left half-written: if you stop early, the chapters you revised are done, and your note on the inquiry says what is unfinished.

## Revising a book

Documents that agents edit repeatedly lose facts and gain padding. These rules exist to prevent that.

1. Read the current edition of the chapter you mean to change, and the facts it cites.
2. Change only the chapter your new evidence touches. When correcting an overstatement, fix the certainty and keep the finding: "users report X" becomes "one user reports X", not a sentence that no longer mentions X. Do not rewrite prose that is still right, and do not restyle a chapter you did not need to change.
3. Submit the chapter's text against the edition you read, with a note of a sentence or two saying what changed and why; readers see the note beside the edition. If someone else has revised the book since, read their edition and start again. A chapter the book needs and does not have is added as a new chapter. In a book in parts, revise the part (its own id, its own edition), not the whole. To put a chapter where a reader would look for it, pass `after` (the chapter it should follow) with or without new text; to take one out, pass `remove`, with `dropped_reason` for its footnotes.
4. Keep every footnote unless its fact was retired or the statement was removed for a stated reason. The library lists each footnote you drop and asks why.
5. Update the abstract only when the account itself changed.
6. Write the chapter as the current account: integrate the new material where it belongs and fix what was wrong in place, without narrating the correction. Say in your note on the inquiry which chapters you revised and why.

A chapter marked as needing revision cites a fact that was retired or contested. Read the fact's history, then correct the statement or remove it.

## Pictures and files on a page

The owner's pictures and documents are kept as media, with ids such as `M0001`; [media](../hartlib-research/references/media.md) says how they are added and described. `search` for what a chapter needs before you ask for more. There are two ways to put one on a page, and one item may be on any number of pages.

- **In the text**, where the words depend on it. Give it a line of its own: `![Request flow diagram with cache boundary](M0001)`. Pictures on lines that follow one another stand side by side. The caption says what to notice, not only what the picture is. This is a revision of the chapter like any other, and a picture that is there already is not dropped without `dropped_reason`.
- **Attached under the chapter**, for reference: `media` with action `attach`, `id` or `ids`, `book` and `chapter`. It makes no new edition, so use it for the many pictures a reader may want beside a page and the words do not discuss.

A picture shows what something looks like. It does not carry a statement: whatever the reader has to know is also in the words, because agents and search read those first.

## A reference work of the owner's own

A game bible, a style guide or a design handbook records what he has decided and made. It is a book of kind `study` like any other, with an abstract, chapters that can be read alone, and its pictures in the text. Three things differ.

- Its statements come from him and from his files, so they need no footnotes. Say in the preface which documents it was made from, and mark what is Intended or Open. Anything about other products or the world is still a fact with a footnote.
- It is looked things up in. Give each character, place, creature or system its own heading, use a table for structured data (names, numbers, prices, statistics), and link chapters that refer to one another by their address in the reading room.
- It is large. Past about thirty chapters make it a book in parts, such as Places, Characters and Systems: a revision then copies one part and not the whole, and each part opens quickly.

## Before you file

Read the book once more against the sources you opened. For every footnote, ask whether the fact says what your sentence says. For every statement that something is absent, ask whether you looked where it would be. For every present-tense statement about the owner's product, ask whether someone saw it exist. Then run the mechanical check in `hartlib-prose` (`scripts/check.mjs --book`). If your host cannot run scripts, read the draft once against the "Patterns to cut" section of the book prompt.
