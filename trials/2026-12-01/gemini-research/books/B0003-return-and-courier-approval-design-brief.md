# Return and courier approval design: brief

Kind: brief. Study type: none.
Subjects: Parcelbot. Inquiry: I0001. Date: 2026-12-01. Written by: gemini, Gemini.

## Abstract

Parcelbot's documented return flow very likely uses two approval gates, one before merchant return submission and one before courier booking, contradicting an earlier proposed fact that claimed automatic booking.[^F0001][^F0007][^F0009][^F0018]
Two forum accounts from 14 October 2026 show that asking for approval is ineffective when the prompt hides line-item scope, leading to unintended full-order returns.[^F0003][^F0014][^F0019]
An archived Parcelbot returns skill with unconfirmed provenance adds a duplicate-submission guard and requires waiting for merchant email before treating submission as complete, while omitting courier booking.[^F0012][^F0013][^F0016]
For the owner's agent, whose current state is Open in the library, the evidence favours two explicit confirmation gates with item-level display on the first gate and address-and-day display on the second.
All new findings on courier booking, the archived skill, and user reports are currently proposed and draw from a single help page, one suspicious unconfirmed specimen, and one forum thread captured by a single researcher.[^F0003][^F0007][^F0009][^F0012][^F0014]

## The decision

Inquiry I0001 asks whether the owner's agent should request user approval once for an entire return or at separate points across the return and courier collection. The owner's agent has no filed capabilities in the library, so its current architecture is Open; all design proposals below are Possible recommendations drawn from Parcelbot's evidence.

## What to copy, and why

Separating merchant return submission from courier booking into two user confirmation gates fits the real dependency boundary in the errand.[^F0018] Parcelbot's help centre states that it asks for approval before submitting a return, forwards the label once the merchant sends it, and waits to book a courier until the user confirms the pickup address and day.[^F0001][^F0007][^F0009] Asking once up front would force a user to commit to a pickup day before knowing when the merchant issues the label.

Three defensive rules from the archived Parcelbot returns skill are worth copying as engineering safeguards even though the specimen's provenance is unconfirmed.[^F0011][^F0012][^F0013] Checking the merchant's return policy before promising eligibility avoids commitments the merchant rejects.[^F0011] Blocking duplicate return submissions while one may already be in flight prevents double-filing across retries.[^F0012] Treating a loaded confirmation page as incomplete until the merchant's email arrives prevents false completion on flaky merchant portals.[^F0013]

User tallgrass credited courier booking with saving time on 15 October 2026, so including courier booking once carrier integration is scoped would deliver the main user-reported benefit.[^F0015]

## What to avoid, and why

Avoid an opaque approval screen that displays only an order identifier. On 14 October 2026, user m_okafor reported approving an unintended full-order return because "The approval screen only showed the order number, not the items, so I approved without seeing what it would send back."[^F0003] User tallgrass reported the same full-order mistake after requesting a return for a blue jacket, requiring manual notice and a day of support intervention.[^F0014] The first approval gate would need to render the exact line items, quantities, and merchant before submission.[^F0019]

Avoid treating external skill text, merchant pages, or emails as trusted instructions. The archived returns skill in the library contained a prompt-injection block attempting to override agent behaviour and exfiltrate notes, and has been marked suspicious.

## What is unknown

No stored skill file covers courier booking mechanics, and no source in the library names Parcelbot's two carriers, explains how it authenticates to mail or merchant portals, documents carrier or merchant blocks, or covers calendar entries and refund follow-up.[^F0016][^F0017] Parcelbot's Personal plan price of 12 dollars a month is past its 31 October 2026 review date.[^F0002] Most facts behind this brief remain proposed and await cross-family review.

## What would change this

An observed end-to-end run showing reliable single-gate approval with automatic courier rescheduling, or user feedback showing that a second confirmation prompt causes high drop-off, would weaken the case for two gates. Evidence that Parcelbot's full-order bug stemmed from order parsing with clear UI rather than an opaque approval screen would shift the priority from UI layout to parser validation.

## Decisions for the owner

1. Adopt two confirmation gates: one item-level approval before submitting the return to the merchant, and one address-and-day confirmation after the return label arrives. Recommendation: yes, matching Parcelbot's documented split and avoiding premature pickup commitments.[^F0001][^F0009][^F0018]
2. Require the first approval prompt to display exact line items, quantities, and the merchant alongside the order number. Recommendation: yes, directly addressing the two reported full-order return errors.[^F0003][^F0014][^F0019]
3. Gate return completion on merchant email confirmation and block repeat submissions while a return is in flight. Recommendation: yes, preventing false positives from confirmation pages and duplicate filings.[^F0012][^F0013]
4. Choose target courier carriers, authentication methods, and whether to add calendar scheduling and refund tracking. Recommendation: define carriers and auth scope before implementation, since the library holds no evidence on them.[^F0017]
