# Drawing conclusions

The library exists so that product decisions rest on evidence. This skill covers the step from books to a conclusion someone will act on.

## Start from the books

Read the study on the subject and the briefs already drawn from it. Use `compare` for a table of attributes across products; each cell carries the fact behind it. If a cell says unknown, it is unknown; do not fill it from memory.

Check what you lean on. A conclusion built on proposed facts, on single-origin facts, or on facts past their review date says so, and is still drawn: a recommendation that rests on one strong report is worth making if it names that report.

## Compare fairly

Describe each product the way its happiest customer would before you describe its weaknesses. A strawman competitor produces a decision that fails on contact with a real user.

Look for the disconfirming case: evidence that a product is stronger than it first appears, or that a complaint is rare.

Do not offer another product's incident as proof that the owner's design is right, unless the same mechanism is at work and you say what it is.

## Write inferences as inferences

A conclusion is a derivation. File it as a fact that rests on the facts you reasoned from, labelled inference, with:

- one likelihood word from the fixed scale: almost certainly, very likely, likely, about even, unlikely, very unlikely, almost certainly not;
- what it rests on;
- what would change it.

Keep an inference the size of its evidence. Three users reporting a failure support "some users report"; they do not support "it fails". Equally, they do support "some users report", with what they reported; they do not reduce to "experiences vary".

Where the evidence suggests something nobody has tested, file a hypothesis: the conjecture, the facts that prompted it, and the observation or experiment that would settle it. A brief that lists the hypotheses worth testing is often more useful to the owner than one that lists only what is certain.

## The owner's product

Every statement about the owner's own product is one of four kinds, and the reader must be able to tell which:

- **Today**: it exists and someone saw it, in the source or in the running product. Say which.
- **Intended**: the owner said so, or a plan says so. Name what says so.
- **Possible**: your reasoned view of what the product could do, marked as yours, with the observation it rests on.
- **Open**: unknown or undecided.

Possible is the projection a brief is meant to contain, so offer it freely. The difference between Possible and invention is that a Possible statement is about what could be and is visibly an opinion. Never write it in the present tense.

## What a conclusion must own up to

Carried over from the strategy documents of the market-research skill.

- **Trace every recommendation to evidence.** Name the fact it rests on. A recommendation that rests on your judgement alone is allowed and says so.
- **Say when the answer is unfavourable.** The owner is better served by "we are behind here" than by a comparison that flatters.
- **Complaints about rivals that are true of the owner's product too.** A pain point a user of his product would have just the same is no argument against a rival. List these; each is a candidate for what to build.
- **White space, asked for or not.** A position is sometimes vacant because nobody wants it. Ground that is open and that users ask for is an opportunity. Ground that is open and unasked for has to be sold before it can be claimed. Say which, from what users said.
- **Give a result with its scope.** A benchmark, an audit or a customer story is stated with who ran it, on what, and how many times. Without the scope it is a different and larger claim.
- **Seen in the source or in the running product.** A capability in the owner's code is not yet one a user can use. Say which you saw.
- **Use the users' words** for their problem, in preference to a vendor's.
- **Re-check before he acts.** Research ages in months. Before a brief the owner will act on, capture the page behind each price, limit and quotation again.
- **Where the brief departs from the owner's account.** If the evidence points away from what he said he wanted, do not choose silently. Quote his statement, give the recommendation and its evidence, and say what deciding the other way would cost.

## The brief

A brief turns a study towards one decision. Its form is in `hartlib-writing-books`. It says what to copy and why, what to avoid and why, what is unknown, and what would change the answer.

Gather every decision that only the owner can make into one numbered list at the end, each with your recommendation, so that he can answer with a number and a word. Do not scatter questions through the text.

## Recording a decision

When you or the owner decide something that rests on research, `file` a decision: what was chosen, the facts it rests on, and the repository and commit where it was applied. From then on, `brief` flags the decision whenever one of those facts is retired or contested. That flag is the reason to record the decision; a choice made on evidence should hear about it when the evidence changes.

When a flagged decision reaches you, read the fact's history, say whether the decision still stands, and record that as a new decision or a note on the old one.

## Answering in conversation

Lead with the answer. Say how sure the evidence makes you in plain words: "this is checked against the vendor's own page", "one user reports this", "the sources disagree". Say what the library does not know. Offer the next step, and take it if it is yours to take.
