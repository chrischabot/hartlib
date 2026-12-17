# Capability study

A capability study answers "how is this done?" across products, in enough detail that a builder can work from it. It is the book the owner's product decisions most often rest on.

## How to work

1. **State the errand** as the user would: what they ask for, and what has to be true for it to be done. "The courier is booked for tomorrow at eleven and the label is in my inbox" is a definition of done; "handles returns" is not.
2. **Look on the shelves.** `search` for the errand, for each product's dossier, and for skill files that mention it. Read what exists before you search the web.
3. **Decompose the errand into steps.** Start from the user's side and go to the confirmation. For a return with a courier collection:
   - find the order and its receipt in mail;
   - read the merchant's return policy and check the order qualifies;
   - file the return with the merchant;
   - obtain the label or code;
   - book the courier, with the label's reference, the address and a time;
   - confirm, put it in the calendar, and tell the user what to do;
   - follow up on the refund.
   Revise the steps as the evidence shows where products really divide the work.
4. **Gather evidence per step and per product.** In rough order of value:
   - the product's own skill files and prompts, as specimens (see `hartlib-product-research/references/specimens.md`). They often state the steps, the approval points and the failure handling outright;
   - the vendor's documentation and help centre;
   - first-hand accounts of the errand being run, successful or not;
   - what users say went wrong (see `hartlib-community-listening`);
   - news of merchants or carriers blocking the product.
5. **Record five things for each step and product**, each as a fact:
   - what the product does;
   - the tools, connectors and sign-ins it uses;
   - where it asks the user for approval, and where it acts unasked;
   - how it fails and what it does then;
   - who blocks it.
   A cell you could not fill is stated as unknown. Do not infer a cell from how a similar product works.
6. **Write "Across the products"**: what they share, where they differ, and why. This is inference; file each conclusion as a derivation.
7. **Write "What an implementer needs"**: the capabilities, connectors, sign-ins and safeguards the errand requires, drawn from the steps. Keep statements about the owner's product in the four kinds: Today, Intended, Possible, Open.
8. **File** the study, or revise its chapters (in a book in parts, the errand's part), and ask for review.

## What makes a capability study good

- **It follows one real run where it can.** A first-hand account of the errand from start to finish is worth more than ten feature lists. If no such account exists, say so in the abstract; that absence is itself worth knowing.
- **It separates what a vendor says from what a user saw.** "Files returns with your approval" on a product page and a user's account of what happened are different facts.
- **It records failure.** Where the agent took over a payment step, sent a message on the wrong thread, or gave up, and what it did next.
- **It dates everything.** Merchants change what they allow.

## The form

The chapters are given in `hartlib-writing-books/references/forms.md`: the errand, the steps, one chapter per step, across the products, what an implementer needs, open questions, not found.
