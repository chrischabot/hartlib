# Technique mining

A technique manual collects how a kind of difficulty is handled, across products. It is what a builder reads when the question is "what works here?"

## What counts as a technique

A technique is a specific, repeatable method with a known place where it works: "book the flight through an aggregator's API instead of the airline's site", "ask the user to complete the second factor in a live view, then keep the session", "open every product page instead of trusting prices in search results". A general virtue such as "be careful with forms" is not a technique.

## Where techniques are found

1. **Skill files and prompts**, as specimens. Rules written after something went wrong are techniques in plain sight. See `hartlib-product-research/references/specimens.md`.
2. **First-hand write-ups** of an agent completing or failing an errand.
3. **Engineering posts and talks** by the people who build these products.
4. **User reports** of a product doing something clever or something that failed. See `hartlib-community-listening`.
5. **Audits and studies** that ran many scripted requests and reported how the product actually completed them.
6. **Documentation of the sites themselves**: a carrier's booking API, a merchant's returns portal, a statement of what automated agents may do.

## How to work

1. `search` the library for the difficulty and read the manual if one exists.
2. For each technique you find, file facts for:
   - what the method is, in one sentence;
   - which products use it, and how you know (stated in a skill file, observed by a user, reported in an audit);
   - where it works and where it fails;
   - what it costs or risks: money, the user's time, an account being closed, a breach of a site's terms.
3. Keep a method the size of its evidence. One skill file stating a rule shows the product is told to do it, not that it works.
4. Note techniques that failed or were abandoned. They save a builder the same mistake.
5. Revise the manual, one chapter per method, each with a note saying what changed.

## Record the terms as well as the trick

Some methods work by ignoring what a site permits. Record what the method is and what the sources say about it, and record what the site's terms or public statements say about automated use. Do not describe a method as safe or permitted unless a source says so. The owner decides what his product does; the manual must let him see the whole trade.

## Tie techniques to errands

A technique matters where an errand needs it. Link each method to the steps of the capability studies it serves, so that a builder reading the study on returns finds the methods for obtaining a label and booking a courier beside the step.
