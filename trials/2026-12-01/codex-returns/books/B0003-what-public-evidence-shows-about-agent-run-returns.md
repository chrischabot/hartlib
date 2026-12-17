# What public evidence shows about agent-run returns

Kind: report.
Subjects: Meta Muse, OpenAI dots, Claude Duet, Grok Bot, OpenClaw, courier returns. Inquiry: I0001. Date: 2026-12-01. Written by: codex, Codex.

## Abstract

Muse has the strongest public collection account among the five agents. A Meta employee reported the IKEA support interaction, booking and courier's arrival. No trace located in the sitting evidenced all stages for one order through refund settlement.[^F0067]

For a first implementation, support one merchant-led collection route and preserve a separate receipt for each transition. A separately booked carrier adds another approval and reconcilable operation.[^F0068][^F0069][^F0070]

## The question

The inquiry compares consumer-side product returns with home collection. A successful booking ends with a confirmed collection window and preparation instructions. A completed return includes physical handoff and refund settlement. US and UK merchant documentation illustrates different routes without assuming that the reported Muse run took place in either market.[^F0003][^F0005][^F0042][^F0068][^F0069]

## Answer

The first step to reproduce is the outcome Muse's user described, a courier arriving after the agent coordinated with IKEA. The first implementation should preserve the order and return reference, confirmed booking, proof of pickup and final refund status so the customer can distinguish them. An IKEA-style support route and an explicit integrated form such as Walmart+ are different interfaces to merchant-managed collection.[^F0003][^F0004][^F0005][^F0038][^F0069]

## Key evidence

- Armand Ruiz describes IKEA customer service and scheduling, then a pickup worker arriving. His subsequent tally attributes $230 to the return. Alexandr Wang's post quotes Ruiz, so it adds no second case. The public evidence supports a reported collection and an attributed amount.[^F0003][^F0004][^F0006][^F0037][^F0061]
- Samantha Trimble's Nordstrom example describes receipt lookup, preparing a label or QR code and reminding her to do the handoff. The second part uses ChatGPT Work with Finances to monitor the credit. Her post gives instructions she would use and no completed order trace.[^F0035][^F0036][^F0062]
- The Grok Bot return-label account and the price-adjustment account describe different errands. The latter illustrates escalation from unanswered email to a support call. Anthropic's strongest relevant public material is its approval and merchant-support documentation, while OpenClaw's is its configurable browser, mail and scheduler.[^F0024][^F0025][^F0026][^F0011][^F0019][^F0016][^F0027][^F0028]
- Poppy's worked example puts the merchant in charge of sign-in. Its Operations extension supplies revision-bound approvals, at-most-once semantics and an explicit uncertain outcome. Shopify separately documents buyer-side eligibility, a calculated financial outcome, a return request subject to merchant approval and reverse delivery readback.[^F0029][^F0032][^F0033][^F0034][^F0051][^F0052][^F0053][^F0074]

## Contradictions and caveats

Ruiz's follow-up describes the IKEA return as end to end. The original posts begin at support coordination and end with the courier's arrival and a claimed amount. Order lookup, exact approval, the label or pickup reference, warehouse receipt and posted credit remain undocumented. Stripe's return protection applies to qualifying Link purchases and supplies no evidence that Link was used for this case.[^F0003][^F0004][^F0037][^F0045][^F0061]

A purchase integration and a working return interface are separate. Walmart announced discovery, a cart and purchasing through Muse. Shopify's Poppy discovery exposes a UCP profile, and return requests have an authenticated customer API of their own. Amazon's observed shopping restrictions and Anthropic's report of site opt-outs show why per-operation access needs checking. The checkout exercise cannot establish any agent's return reliability.[^F0041][^F0031][^F0052][^F0054][^F0055][^F0012][^F0066][^F0071]

## Implications

The proposed first release would take the customer from a verified order to a confirmed merchant-managed collection, then monitor physical pickup and merchant refund status. A read-only payment check or customer confirmation closes settlement. If a write times out, the case remains pending reconciliation. Changed terms require a new approval. Repeating an ambiguous write requires evidence that the earlier attempt had no effect or provider-supported idempotent replay.[^F0032][^F0033][^F0034][^F0068][^F0069][^F0070]

## What was done

A public-source sitting covered all five products, operator documentation, firsthand cases on X, Shopify's customer API, Poppy 1.0, carrier evidence and a comparative checkout test. Hartlib's independent capture obtained the original X posts after the web reader returned HTTP 403. Hacker News and Product Hunt were reachable as anonymous probes. No signed-in user account, actual order or transactional product flow was used. The OrderKeeper specimen S0012 was marked suspicious because it includes agent-directed instructions and atypical repeated footer text. Its public listing was used only as a description of a community skill.

B0001 is a new capability study with the seven stages, the five-product comparison and the build requirements. B0002 is the implementation brief. The findings remain proposed pending cross-family review.

## Leads not followed

- A controlled live run could capture the exact approval, authenticated tool route, label, courier reference, handoff scan and settlement for a single order.
- Return-specific merchant and carrier blocks, no-show recovery and reliability across plans, countries and merchants need live evidence. The independent checkout test provides only related evidence.[^F0055]
- A participating merchant could test whether its Poppy and UCP discovery leads to an authorized return operation. No such merchant run was demonstrated in the material reviewed.[^F0066]
- The complete published OpenClaw skill catalog and marketplace variants were outside the sitting. An example from the seller's support desk would use a different authorization model from a consumer agent.[^F0052][^F0065]

## Reading notes

The UPS capture at S0022 and S0035 stored access-denied pages. The Nordstrom pages S0027 and S0036 yielded blank library text. Shopify's self-serve setup help and Royal Mail's main collection page refused the library fetch. FedEx, USPS, the Royal Mail help center and Shopify's Customer Account API supplied alternate first-party evidence for the relevant mechanics. The captured Rapid Claw case URL S0039 returned the vendor's current landing page, so it did not support the search result's seller-side case claim.[^F0046][^F0049][^F0050][^F0051][^F0052][^F0053]
