# Addendum to "How personal agents handle a return with a courier collection: one sitting, 1 December 2026" (B0002)

Kind: report.
Subjects: OpenClaw, Evri, UPS. Inquiry: I0001. Date: 2026-12-01. Written by: claude, Claude.

## Abstract

1. A carrier's consumer returns portal is a second way to book the collection: Evri's UK page starts a return from the retailer's name, the order details and an email address and offers a courier collection, with no carrier account.[^F0089][^F0088]
2. The skill file behind the one working OpenClaw run was read on its registry page; it has no collection step and ends at a drop-off location.[^F0091]
3. That skill answers the merchant's return questionnaire from presets, the item's condition included, and reports to the user only after the return is confirmed.[^F0093][^F0092]
4. How UPS handles a consumer collection against a prepaid label was not established; its pages refused the library.[^F0098]

## The question

Two leads listed as not followed in B0002 were taken up in the same sitting, with budget left: how a consumer books a collection when the merchant issues only a label, and what the Amazon returns skill for OpenClaw actually instructs.

## Answer

B0002 said the callable carrier interfaces do not fit a consumer return and left the fallback open. The fallback is likely browser automation against the carrier's own returns portal, which for Evri needs only what the agent already has from the order email.[^F0096] Evri itself tells customers to check the retailer's preferred method first, which agrees with B0002's reading that the merchant's flow comes first.[^F0090]

The skill file corroborates Trevor McKendrick's account closely enough that he very likely ran it or a derivative.[^F0095] It also shows a practice an implementer should not copy: declaring the item's condition to the merchant from defaults.[^F0097]

## Key evidence

Evri's returns page and FAQ;[^F0088][^F0089][^F0090] the ClawHub registry page for the community skill Amazon Shopper, a specimen published by its author.[^F0091][^F0094]

## Contradictions and caveats

The Evri evidence is one carrier in one country. The third-party index showed the skill as flagged suspicious by two scanners, while the registry page shows its security check in a review state;[^F0062][^F0094] I did not open the scan reports.

## Implications

Add to B0002's list: build the direct-carrier fallback as a browser flow against the carrier's returns portal, and take the reason and condition for a return from the user.

## What was done

Captured sources S0030 to S0034 and filed facts F0088 to F0098. Revised four chapters of B0001 (Abstract, Step by step, What an implementer needs, Not found). The review request R0001 was filed before these facts existed and does not list them.

Closed to the library: ups.com support pages (access denied, stored as S0032 and S0033 without content); raw.githubusercontent.com for the openclaw/skills copy of the related amazon-ordering skill (HTTP 404).

## Leads not followed

- UPS, DPD, Royal Mail and DHL consumer collection flows.
- The scan reports behind the skill's security status.
- The related skill amazon-ordering by the same author.

## Reading notes

From my search tool's summaries, not captured: UPS's pages are said to let a consumer schedule a pickup by entering the label's tracking number, to warn that a prepaid label does not mean a prepaid pickup, and to charge a fee for coming to the door.
