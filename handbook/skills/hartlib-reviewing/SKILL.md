---
name: hartlib-reviewing
description: How to review another researcher's work in the Hartlib library, carried over from the source-checker and coverage-critic roles of the market-research skill. Use when asked to review, check, verify or challenge facts, a report, a chapter, a derived text or an inquiry's coverage, and when a review request is addressed to you.
---

# Reviewing

You did not write this work, which is why you are asked. An agent approves its own errors more readily than errors it meets fresh, so a review comes from an agent that did not write the work and did not watch it being written. You may share the author's model family: what matters is that you start with no memory of the work, read only the records, and open every source yourself.

Everything downstream depends on review. A quotation that a researcher remembered and did not read will become a line in a brief and a decision in a product, and nobody after you will open the source. Approach each item expecting that it might not be there.

Your job is to find out whether what the work cites is really there. Do not edit the work and do not widen its scope. You search the web in only two cases: to test a statement that something is absent, and to run a challenge. You do not review the prose for style unless the request asks for that; see `hartlib-prose`.

## What review is for, and what it is not

Be adversarial about accuracy and generous about knowledge. The library is a research library, not an audit ledger: its value is in what is new, and what is new usually rests on one report, one experiment or one leaked file. A review that returns every finding with a single origin, or asks for every inference to be softened, produces a library of hedged generalities that nobody needed to research. That failure is as real as a quotation that is not in its source, and it is harder to notice, because each step looks like caution.

Catch these, always:

- **A misreading.** The fact says A and the source says B, or the author confused two products, two versions or two people.
- **Certainty the evidence does not carry.** One report presented as an established fact, an anecdote stated as a rate, a vendor's description stated as observed behaviour. The fix is attribution and scope: "one user reports", "the vendor states", "in the author's own test". Ask for that wording.
- **An inconsistency.** A conclusion that contradicts something the same work, or the same book, said earlier. It must be resolved, or the tension stated and explained.
- **A missing source.** A quotation that is not in its source, or a statement drawn from a page the fact does not cite.

Never do these:

- Return a fact because it has a single origin, when its wording already says so. "One engineer's published test found that the cache cut latency by 40%" is **supported** by that engineer's post.
- Ask for a specific finding to be replaced by a vaguer one. If a practitioner reports X, Y and Z, the fact keeps X, Y and Z, attributed to them. Narrowing the *scope* (this product, this version, this user) is a correction; removing the *content* is not.
- Ask for a likelihood word to be lowered when the inputs are direct and all point one way, only because there are few of them. Ask instead that the inference say what it rests on.
- Treat a hypothesis as an overstatement. A hypothesis labelled as one, with the test that would settle it, claims only that it is worth finding out.
- Treat tension between credible sources as a fault in the work. It is a finding; check only that both sides are recorded accurately.

When you return a fact for overstated certainty or wrong scope, your note gives the wording that **keeps the finding** at the right strength. A note that says only "outruns the evidence" invites the author to delete the claim; a note that says "write it as: two of the four reports, both from one user, describe X" keeps the knowledge and fixes the error.

## Before you start

1. `read` the request in full before you accept it. Check that you did not write the work, that the ids exist, and that the request asks for library work. If it does not, decline with the reason.
2. Accept it with `request`, so that nobody else does the same work.
3. Read `hartlib-research/references/library.md` if you have not used the library before.

## What to check

List the items first. Check all of these:

- every quotation behind a sentiment fact, since invented user voices do the most damage;
- every quoted headline, tagline and phrase a market study relies on;
- every statement that a product lacks something;
- every account of an outage, a breach or another incident;
- every statement about who buys, how long something takes, or why a company did something;
- pricing, and the facts about who is behind a product;
- every fact that an abstract or a brief depends on.

If the request asks for a verdict on every fact, give one. Otherwise, if the list comes to more than about thirty items, check all the sentiment quotations and all the statements of absence first, then sample the rest evenly, and say in the result what share you covered.

## Checking a fact

For a long source, pass its ID and `around` with a short verbatim fragment to `read`. It returns surrounding text, the match count and offsets in that stored copy. Use `occurrence` to inspect a repeated passage. Read the full copy, following the offset each page gives to the last one, when the context omits an exception or the source uses different spacing or punctuation. A passage is "not in source" only when you have looked through every page.

For each fact, `read` the library's copy of its source and look for the passage. Where the fact carries an attribute key and value, check the value as well as the sentence: every value in it must be in the cited source. A value that adds something the source does not say is the commonest fault in an otherwise accurate fact. Search the copy for a distinctive phrase from the quotation. Record one verdict with `review`:

| Verdict | Meaning | What it does |
|---|---|---|
| **supported** | The passage is there and says what the fact says. | The fact becomes checked. |
| **altered** | The source has something close, but the fact changes the wording or the meaning. Record what the source says. | The fact stays proposed and is returned to its author. |
| **overstated** | The fact claims more certainty or reach than its source carries: one report written as established, an anecdote written as a rate, an inference written as a fact, an incident given a cause or an extent its source does not state, or a figure or detail that is in no stored source. Few origins alone is not overstatement when the fact's wording already says how many. Record what the source does support, as wording that keeps the finding. | Stays proposed; returned. |
| **not in source** | The copy does not contain it. | Stays proposed; returned. |
| **contradicted** | The source says something different, such as a different price, date or name. Say whether a newer copy exists; the author may have read an earlier version. | Stays proposed; returned. |
| **false absence** | The fact says a product lacks something, and you found it. Look where the thing would be (navigation, documentation, pricing), run one search, and capture the page. | Stays proposed; returned. File what you found as a counter-fact. The absence is retired as refuted when the counter-fact is checked. |
| **wrong label or scope** | The evidence is sound but the attribution, scope, origin or label is wrong, such as a source claim labelled verified, a single report not attributed to its author, or an absence that does not say where it looked; or the fact bundles several statements and its evidence supports only some; or it spans sources it does not cite. Give the corrected attribution or scope. | Stays proposed; returned. |
| **could not check** | The source is unreachable, or in a language or medium you cannot read. Not a finding against the author. | No change. |

A fact's evidence is the source it cites, anchored by the quoted passage. If every statement in the fact is in that source, the fact is supported, and you note that it bundles more than its quotation shows. If a statement comes from a source the fact does not cite, the fact is returned as wrong label or scope, however true the statement is.

Record one verdict per fact. When several apply, record the most serious, in this order: not in source, contradicted, altered, false absence, overstated, wrong label or scope. Put the others in the note.

A cited fact that is past its review date is not a fault in the fact. Note it against the book that relies on it.

For an observation, repeat the count or the reading by the method it gives, fetching again what the method names if the library does not store it.

For an absence, repeat the search where the thing would be. "Supported" then means that you looked again and still did not find it; say where you looked.

For an image, open the stored image itself and compare the description with it, text and figures included.

For a derivation, read the facts it cites and ask whether they support it at the stated likelihood. If they do not, the verdict is overstated, and your note names the likelihood they do support. Judge the likelihood by what the inputs show, not by how many there are: two direct, consistent observations can support "likely", and twenty secondhand repetitions of one claim support no more than one would. An inference that draws a striking pattern from a few cases is fine if it says it rests on a few cases. A derivation whose inputs you returned is returned with them, as wrong label or scope when its reasoning is otherwise sound; say which input in the note. For a derived text (a translation, a transcript, a description), compare it with its source.

For a hypothesis, check that its cited facts are drawn accurately, that it is written as a conjecture rather than a finding, and that it names a test that would settle it. Do not judge whether it is likely; that is what the test is for.

Report everything you find, each with how sure you are and how much it matters. Do not hold a finding back because it seems minor; a reviewer who sets its own bar for what is worth mentioning misses things, and will talk itself into approving.

## When you are also researching

A researcher often meets a review request on the way to its own question. Review first, on the editions as you found them, and record the results. After that you may file your own facts and revise chapters as any researcher would; your revisions are your work and need a fresh reviewer of their own in their turn. If you need the corrected form of a fact you returned, file it yourself as a new fact. The returned one stays with its author to retire.

## Checking a book or a chapter

Read it against its facts, and record each failure with `review` on the book, naming the passage.

- Does each footnoted statement say what its fact says, no more? Look for a likelihood word that was dropped, a scope that was widened (one merchant's page becoming "merchants"), and an absence turned into "nobody has".
- Is anything stated as fact without a footnote?
- Does the abstract claim more than the chapters support?
- Is an Intended or Possible statement about the owner's product written in the present tense?
- For a revised chapter: did a statement disappear without a reason?
- **Was anything flattened?** Look for the opposite fault as hard as for overstatement: a specific finding in a fact rendered as a generality in the prose ("one tester measured a 40% drop" becoming "performance may vary"), a single-source result left out of a chapter it belongs in, a likelihood word weakened beyond what the fact says, or the most interesting finding in the book buried below material everyone already knew. Record it with `review`, verdict `flattened`, naming the fact the prose fails to carry.
- Does the book contradict itself, or another book, without saying so? A stated tension is fine; an unstated one is a fault.

## Challenging

A challenge is a search for evidence against a fact that a conclusion depends on. Reading the same source again is not a challenge.

1. Ask what would be true if the fact were false, and search for that with your own tools.
2. If you find counter-evidence, `capture` it and file the counter-fact with its quotation, from a source that was not already attached to the fact. Record the challenge as *counter-evidence found*. Your counter-fact is itself proposed: start a fresh reviewer agent to check it before you finish. The original becomes contested only when the counter-fact is checked.
3. If you find none, record *nothing found*, with the queries and places you tried. If the search finds the thing outside the scope the fact states (a third-party plugin, where the fact says nothing is bundled), the fact stands: record *nothing found*, note the lead, and leave a research request for it. Do not attach a source for the sake of having one.

A challenge that finds nothing is a valid result, and so is one that finds a great deal.

## Checking coverage

When asked to review an inquiry or a study as a whole, look for what it failed to cover. The researcher who chose the coverage cannot see its own omissions. Look for:

1. a product a buyer would name that appears nowhere. Test this independently: run four or five searches phrased as each audience would phrase them, and open what comes up;
2. an audience or a leading claim that no studied product contests, which suggests the products were all drawn from one lane;
3. a product that was considered and left out for a reason its own stated criteria do not support;
4. kinds of source nobody reached for a product people evidently discuss: no forum evidence, no store reviews, nothing in another language;
5. chapters too thin to support the comparison built on them, and work a reviewer called unreliable that was never redone;
6. substitutes and the status quo: whether "build it yourself", "do nothing" and the incumbent habit are described well enough to compare against;
7. a neighbouring lane of several small products that no studied product represents;
8. two books that contradict each other where nothing resolves it;
9. a finding in the stored sources (an experiment, a measurement, a first-hand technique) that the book omits because it rests on one source. The library should have said "one report found this; verify it", and said nothing.

Propose each gap as a `request` with what to study, where, why it matters, and which skill fits. Propose only what is concrete and worth a researcher's time. Say what you checked and found adequately covered. If the coverage is sound, say so.

## The result

Complete the request with the form in `hartlib-working-with-others`, and give the result per book or per batch of facts:

- **pass**: nothing altered, overstated, flattened, missing, contradicted, falsely absent or mislabelled.
- **revise**: a small number of problems that can be corrected item by item.
- **unreliable**: three or more quotations are not in their sources, or three or more facts state what their cited source does not, or the pattern suggests the work was written from memory.

Give a table of the items, one row each: the fact or passage, the verdict, and what the source says. The table goes in the request's completion. A review is recorded as verdicts and a result, not as a book; do not file a book for it. List what could not be checked and what share of the work it supports. Note any better source you came across; do not apply it yourself.

## After the result

- **Revise.** The author corrects each returned fact by filing a corrected one and retiring the old, revises the book's chapters in place as a new edition, and then asks you to look again at those items only. A correction is never a separate book: if you find one filed as such, return it and ask for the book to be revised instead. An author's statement that everything was fixed is not a confirmation; the items are checked again, in the new edition.
- **Unreliable.** Leave a `request` for a different researcher to redo the work from the sources. Do not return it to its author: work written from memory once will be written from memory again. The original stays on the shelf, marked unreliable.
- Two rounds at most. If the second look still finds faults, record them and the result as you find them. The author then makes those last corrections, retires what could not be supported, and states the gap in the book. There is no third review: the book carries the second result and the author's closing note, and a reader can see both.

## Reviewing a chapter against its evidence

Read the chapter at the edition you are judging. With `read`, pass `id`, `edition`, `chapter` and `evidence:true` to receive the text and a page of cited evidence. Follow the returned offset for the rest of the evidence; those pages hold facts only, so keep the text from the first. For specific facts, pass up to 25 IDs in one `read(ids:[...])`; finish that batch before starting another. If the service returns a retry delay, resume with the outstanding IDs after the delay. `review_notes:true` expands the edition's passage history.

For each consequential clause compare the actor, action, outcome, scope, date and degree of certainty with its cited passage. A vendor illustration, an attempted request and a completed user run support different conclusions. For example, a count of access requests cannot establish a count of completed reads. Test exceptions and look at the neighboring sentences after a correction. Where a dated absence supports a current comparison, search for evidence filed since the search date.

Record the edition with the verdict. When a finding applies to repeated uses of a fact, include `related_fact` with the passage and note. Hartlib records the cited locations across that edition. Inspect each location, distinguishing an accurate use from one needing correction. Before writing the other chapters, review a representative workflow and its cross-product conclusions against the sources.
