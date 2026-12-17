# Forms

Use the smallest form that carries what you found. Lengths are guides for an ordinary case; a central subject deserves more, and padding a small one helps nobody. A chapter of a fixed form that has nothing true to say is one line, saying so and why.

A form fixes the chapters so that books can be compared and found. It does not write the chapter. Each chapter still needs its one takeaway, as the book prompt in `hartlib-prose` requires.

Every book begins with this header:

```markdown
# <Title>

Kind: <study | brief | decision>. Study type: <dossier | capability study | technique manual | market study | survey | book in parts>.
Subjects: <entities>. Inquiry: <id or none>. Date: <YYYY-MM-DD>. Written by: <lane>, <model>.
```

Then an abstract of at most twelve statements, each footnoted. A footnote is the fact's id in this form: `[^F0012]`.

## Bible

The reference book for something the owner is making, such as a game: its world, its characters, its rules, its look. It is filed as a study when he asks for one. What he invented is true because he says so, so it needs no footnotes; name the document it comes from where there is one, and keep the four kinds of statement in the writing skill (today, intended, possible, open) apart. Anything it says about the world outside, such as how a real mill worked or what another game does, is footnoted like any other claim.

Make it a book in parts once a kind of thing has more than a few entries: one part for characters, one for places, one for creatures, one for the look, and one chapter to each entry, so that every entry is a page of its own. An entry opens with what the thing is and what it is for. Then come its particulars, in a table with the same rows in the same order for every entry of its kind, so that two can be compared. Place the one or two pictures that define it in the text, and attach the rest of its reference under it.

## Book in parts

A topic too large for one volume, such as every personal agent the library follows. The whole book has an abstract and opening chapters that give the full picture across its parts; each part is a dossier, a capability study or another form below, revised on its own.

```markdown
## Abstract
## How to read this book
What the parts are and how a chapter inside a part is named ("Part / Chapter").
## What they are
One paragraph per subject the parts cover.
## What they share
## Where they differ
## Quirks worth knowing
## What the library does not know
```

There is no report form. The account of a sitting goes in a note on the inquiry: the question and the decision it serves, what was done, the venues searched and those that were closed, sources marked suspicious, what was not found, the leads not followed (also in the notebook), anything a tool told you about a page the library could not copy, and which chapters of which books were revised.

## Dossier

A study of one product. The general chapters apply to any product. A product of a known type adds that type's profile.

```markdown
## Abstract
## What it is
In their words, quoted, then in yours. State the unit and scope of the research.
## Who is behind it
For a company: founded, size, funding, ownership as far as published. For a product
within a larger company: its place in the parent and how much the parent appears to
invest in it, not the parent's history. For an open-source project: maintainers,
governance, sponsors, licence and how active it is. Each fact footnoted, or "not found".
## What it does
The feature inventory, one row per feature: the vendor's name for it, what the vendor says
it does, what it requires, its limits and callouts, reports of it failing, and where it is shown.
## Limits the vendor states
What the product does not do, by the vendor's own account, gathered in one place.
## Who it is for
The users they name and show, and the segments they evidently do not serve.
## How it is used and run
Getting started, what must be installed or connected, how it is delivered.
## Pricing and availability
As it stands now, with the date of the pricing page.
## Strengths
## Weaknesses and limits
From their own documentation and plain inspection.
## Where it is heading
Roadmap, recent launches, stated direction.
## Screenshots and media
What was captured, what each image or video shows, and who published it.

## What users say
### Where this comes from
The venues searched, the period covered, the venues that could not be reached,
and the biases to keep in mind.
### What people love
### Pain points
### Why people switch to it
### Why people leave it, and where they go
### What people ask for and do not get
### Incidents and controversies
### How sentiment has moved over time

## Assessment
What this product understands that others do not, and where it is weak. Inference, marked as such.
## Against the owner's product
Where they are ahead, where the owner's product is ahead (Today and Intended kept
apart), where they overlap, and complaints about them that are true of the owner's product too.
## Not found
```

**Personal-agent profile.** A dossier on a personal agent adds these chapters after "How it is used and run":

```markdown
## Where it runs
The user's machine, a vendor machine per user, or a phone, and what that implies for sign-ins and blocking.
## How the user talks to it
Channels, voice, the conversation model.
## Model, harness and tools
How it drives inference, uses tools and drives a browser.
## Machinery
A table of the layers it is built from, one row each, with the exact names: mail, calendar,
browser, MCP, skills, other tools and services, channels, scheduling, memory, credentials
and payment, runtime, system prompt. Unknown rows are stated as unknown.
## Identity and payment
Whether it holds its own email, phone number or payment method.
## Approval and reporting
What it does unasked, what it confirms, how it reports.
## Proactivity
Schedules, triggers, standing goals.
## Memory
## Connectors
Mail, calendar, MCP servers and other integrations, and where they come from.
## Skills and prompts
What ships, what is popular, what the prompts reveal, and how sure the provenance makes you.
## Safety posture
## Where it is blocked
Merchants and sites that refuse it.
```

Other product types get a profile of their own when the library first studies one. Where a chapter does not fit the product, say so in a line and move on.

## Capability study

A study of one errand across products, such as arranging a return and its courier collection.

```markdown
## Abstract
## The errand
What the user wants done, end to end, and what "done" means.
## The steps
The errand decomposed. One line per step.
## Step by step
One chapter per step: what each product does, the tools and connectors it uses,
where it asks for approval, how it fails, and who blocks it. Unknown cells are stated as unknown.
## Across the products
What they share, where they differ, and why.
## What an implementer needs
The capabilities, connectors, sign-ins and safeguards the errand requires.
## Open questions
## Not found
```

## Technique manual

A study of the methods agents use on one kind of difficulty, such as sign-in with a second factor.

```markdown
## Abstract
## The difficulty
## Methods
One chapter per method: what it is, which products use it and how we know,
where it works, where it fails, and what it costs or risks, including terms of service.
## Not found
```

## Market study

A study of how one product presents itself and grows. The chapters are given in `hartlib-market-and-positioning`: the claim, how they name the problem, the customer and themselves, messages by audience, proof, vocabulary, tone, how the message has changed, the ground they hold and leave; then the timeline, first users, channels, pricing as a growth lever, motion, what worked and what did not.

## Survey

A study of a market or a field as a whole. Its chapters are given in `hartlib-market-and-positioning/references/survey.md`.

## Brief

A study turned towards a decision. Two pages.

```markdown
## Abstract
## The decision
## What to copy, and why
## What to avoid, and why
## What is unknown
## What would change this
## Where this departs from the owner's account
Only if it does: his statement, quoted; what the brief recommends instead; the evidence.
## Decisions for the owner
One numbered list, each with a recommendation.
```

## Decision

```markdown
## What was decided
## Why
The facts it rests on, footnoted.
## Where it was applied
## What would reopen it
```
