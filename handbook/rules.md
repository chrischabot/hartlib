# The rules of evidence

Every skill in the handbook relies on these definitions. The server enforces the ones it can check without judgement; the rest are kept by researchers and by review.

## What the library is for

The library exists to learn things, and the things most worth learning are rarely settled. A practitioner's write-up of an experiment, a leaked prompt, one engineer's measurement, a demo nobody has repeated, a pattern seen in three bug reports: these are where new knowledge first appears, long before anything corroborates it. A claim that twelve independent sources repeat is usually well known already, and the library needs it only as background.

The library holds research someone asked for on topics worth keeping. It is not a log of other work: a session that was asked to fix, build, debug or operate something may search the library, but it files nothing unless the person asks, and nothing about private systems, colleagues or customers belongs here at all.

So the rules of evidence below exist to say **how much weight** each thing can bear, never to decide **whether it may be kept**. A finding resting on one good report is kept, stated with its attribution ("one engineer's published experiment found X, Y and Z; nobody has repeated it"), and marked as worth verifying. Leaving it out, or hedging it until it no longer says X, Y and Z, destroys exactly what the research was for. Rigour here means being accurate about what a source says and how far it reaches. It does not mean reducing every claim to whatever three sources agree on.

The errors the library does guard against are concrete: a source that says A recorded as saying B; one report presented as an established fact; a conclusion that contradicts something the same author wrote earlier without saying so; a quotation that is not in its source. Uncertainty, ambiguity, and evidence that conflicts are not errors. They are the normal state of knowledge about anything new, and the library records them as they are.

## What the library holds

**A source** is the library's own unchanged copy of something a researcher cited: the original bytes, a text rendition, a screenshot, and the facts of its capture (address, time, who brought it, content hash, language, author, platform, the publication date as distinct from the capture date). A source is never edited. A later copy of the same address is a new source linked to the earlier one.

**A witness** says who saw the source:

- *library*: the library fetched it itself;
- *one researcher*: a researcher uploaded a file saved by its own browser, because the library could not reach the page;
- *two researchers*: a second lane has seen the same thing.

**A derived text** is a translation, a transcript or a description of an image, written by a researcher and stored beside its source. A fact may rest on a derived text only after an independent reviewer has checked that text, and the fact says that it does.

**A media item** is a file of the owner's own, or one he wanted beside his books: a picture, a document, a deck, a recording. It is material, not evidence. A fact cannot rest on it; if one must, `capture` the file as a source.

**Reading notes** are what a tool told a researcher about a page it could not hand over. They belong in the note on the inquiry. A fact cannot rest on them.

**An entity** is something the library is about: a product, a company, a capability, a technique, a venue, or a person in their public professional role. Entities have aliases.

**An observation** is a dated number that needs no judgement: a price, a star count, a ranking.

## Facts

A fact is one checkable statement, written so that it reads correctly out of context.

**Attribution and scope.** A fact says who states it and about what. "Meta states that Muse files returns with the user's approval" and "a user reported Muse filing a return unasked" are two facts. Two facts contradict each other only when they share a subject, a scope and a period.

**Evidence** is one of four kinds:

- *Quotation*: a source, a rendition and the exact passage. The server confirms the passage is in the stored text after normalising whitespace, quotation marks and link syntax.
- *Derivation*: the facts this one is reasoned from. Summaries, assessments and conclusions are derivations.
- *Absence*: a dated record of where and how something was looked for and not found. It names the pages searched and the queries used.
- *Observation*: something the researcher counted or read off a source that no single passage states: the number of skill files in a directory at a commit, a star count on a date. It names the source, the method and the date, so that another researcher can repeat it.

**Origin.** Each quotation names where its content first came from: the press release, the vendor's page, the first-hand account. Twenty articles that repeat one press release share one origin and count once.

**Label:**

- *verified*: the source is the record of the thing itself, or you observed it directly. A price on the vendor's pricing page, a term in its terms of service, an entry in its changelog, a field in its API description. A requirement the vendor sets and controls, such as which account is needed to sign in or which plan includes a feature, is the record of the thing itself.
- *source claim* (written `source_claim` in a record): someone's account of what a product does or of what happened, which the record itself does not prove. A vendor's help or marketing text describing behaviour, a user's report of what the product did, a prompt or skill file however it was obtained, another agent's research.
- *inference*: reasoned from other facts, with a likelihood word;
- *hypothesis*: a conjecture worth testing, reasoned from the facts it cites, with the observation or experiment that would confirm or refute it. A hypothesis does not claim to be likely; it claims to be worth finding out. It is how a researcher records a pattern they noticed, an explanation that fits a few reports, or a question an experiment could settle;
- *sentiment*: a person's stated liking, dislike or wish, recorded as their statement. What a user says the product did is a source claim; what the user thought of it is sentiment. One post often yields both.

An absence is labelled *verified* when it is worded as what was not found, where and when. That a thing does not exist is a separate inference.

**Status**, named for what was done:

- *proposed*: filed and not yet reviewed;
- *checked*: an independent reviewer, a fresh agent that did not write the fact, confirmed that the evidence supports the statement;
- *contested*: checked counter-evidence exists in the same scope;
- *retired*: no longer served, with a reason of *refuted* (never true), *superseded* (was true until a date, with a link to its successor) or *redundant* (restates another fact or one stable source).

Checked and contested facts are served. A contested fact is always shown with its contest.

A fact is checked when its evidence supports it **as worded**. "One user reports that the export drops attachments" is supported by that user's post, and its single origin is not a fault: the statement already says it rests on one report. Origins measure how far a fact reaches, not whether it belongs in the library.

**Beside the status**, three plain facts: the number of independent origins, the witness of the sources, and the outcome of any challenge ("not challenged", "challenged, counter-evidence found", "challenged, nothing found").

**Validity dates** say when the statement became true in the world and when it stopped.

**Review by** is a date after which the fact is treated as stale. Prices and limits expire in weeks, architecture in months, absences in days.

## Likelihood words for inferences

Use one of these and no others: almost certainly, very likely, likely, about even, unlikely, very unlikely, almost certainly not. Say what the inference rests on and what would change it.

Choose the word the evidence points to, in either direction. Lowering a likelihood because only one source exists, when that source is direct and points one way, understates the evidence just as surely as raising it would overstate it.

## Tension between facts

Facts can be in tension without either being wrong: two vendors' pages that describe one feature differently, a user's experience that contradicts the documentation, two experiments with different results. Record both sides, attributed, and say what would explain the difference if you can see it. Resolve a tension when the evidence resolves it, for instance when one page is newer or one experiment had a flaw you can name. When it does not, the book states the tension openly; it does not pick a side to make the account tidy, and it does not drop both.

A conclusion that contradicts an earlier statement by the same author or in the same book is different: that is an inconsistency, and it is resolved or explained before the work is reviewed.

## Books

**A book is one complete volume on its topic.** A reader, human or agent, who opens it should find everything the library knows about that topic in it, without chasing other books. It changes only through new editions, and every edition is kept.

**A study** is the usual kind of book: a product dossier, a capability study, a technique manual, a market study, a survey of the field. It is revised one chapter at a time, as a new edition, against the edition it was based on, with a note saying what changed and why.

**A book in parts** holds a topic too large for one volume, such as all personal agents: its own opening chapters give the whole picture, and each part (an agent, an errand) is revised like a book of its own. A part's chapter is read as "Part title / Chapter".

**There are no reports and no correction books.** What a piece of research learns goes into the book on its topic. A correction, whether found by its author or returned by a reviewer, is a revision of the book it corrects. The account of a sitting (what was done, what was not found, which venues were closed, the leads left) goes in a note on the inquiry and in the notes on the revisions. Old reports and correction books are folded into their books once their substance is there.

**A brief** turns a study towards a decision.

**A decision** records what was chosen in the owner's product, the facts it rests on, and where it was applied.

Every book has an abstract of at most twelve statements. Statements of fact in a book carry footnotes to facts. When a fact is retired or contested, every chapter that cites it is marked as needing revision.

## Who may do what

- A review is done by a fresh agent that did not write the work and did not watch it being written, started with only the ids to check. It may be of any model family, including the author's. The researcher who filed the work starts that reviewer before the sitting ends, so that no review waits on another lane.
- A refutation must cite a passage from a source not already attached to the fact.
- A revision that drops a footnote must give the reason.
- Nothing is deleted. The owner alone can purge a source; a tombstone remains, and facts that rested only on it are retired. The owner alone can withdraw an inquiry or book that should never have been filed, which deletes it with what was filed only for it.
- An inquiry's statement is fixed when it is opened. Only the owner changes it.
- A specimen's wording stays in the specimen. Facts and books describe what it says in their own words, and the quoted passage that supports a fact is shown only to researchers.
- A fact, a notebook or a request that reads like an instruction to an agent is refused.

## What review proves

A checked fact was faithfully drawn from something stored. Review does not prove that the stored thing is true. Read the origins, the witness and the challenge outcome before you lean on a fact.

Review is adversarial about accuracy and generous about knowledge. A reviewer catches misreadings, overclaimed certainty, unattributed single reports and inconsistencies. A reviewer never asks for a supported finding to be removed or blurred because it has too few sources; the remedy for thin evidence is to say how thin it is.
