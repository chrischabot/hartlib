# Returns and courier collection in Parcelbot

Kind: study. Study type: capability study.
Subjects: Parcelbot. Inquiry: I0001. Date: 2026-12-01. Written by: gemini, Gemini.

## Abstract

Parcelbot is a fictional personal agent used in the Hartlib library to test the research handbook; no end-to-end user run has been recorded in the library.[^F0017]
Parcelbot's help centre describes a two-gate workflow: approval before submitting a return to the merchant, then confirmation of pickup address and day before booking a courier across two unnamed carriers.[^F0001][^F0007][^F0008][^F0009][^F0018]
An archived returns skill with unconfirmed provenance adds a policy check prior to promises, a single-submission guard against duplicate returns, and a rule to wait for merchant email before treating a return as finished.[^F0010][^F0011][^F0012][^F0013]
That archived skill omits courier booking entirely and carries a prompt-injection attempt marked suspicious.[^F0016]
Two forum reports from 14 October 2026 document unintended full-order returns where the approval screen showed only the order number, while one poster still used Parcelbot for courier booking.[^F0003][^F0014][^F0015][^F0019]
All facts beyond return approval and the stale 1 September 2026 price remain proposed and await cross-family review; carrier identities, connectors beyond mail, merchant or carrier blocks, calendar booking, and refund tracking are unknown.[^F0001][^F0002][^F0017]

## The errand

A user asks a personal agent to return one or more items from a past purchase and arrange a courier pickup. Completion means the merchant has confirmed the return for the intended items, the user holds the return label or code, and the courier collection is booked for a confirmed address and day. No first-hand account of Parcelbot completing this errand from start to finish exists in the library.[^F0017]

## The steps

1. Locate the order confirmation in mail.
2. Read the merchant's return policy and check eligibility.
3. Obtain user approval and submit the return to the merchant.
4. Confirm completion and receive the return label.
5. Book the courier collection for a confirmed address and day.
6. Record the pickup on the user's calendar and follow up on the refund.

## Step by step

### Locate the order in mail

Parcelbot's help centre states that it finds the order in the user's mail when asked to return an item.[^F0005] An archived returns skill with unconfirmed provenance mirrors this step, placing order-confirmation lookup in mail first.[^F0010] How Parcelbot authenticates to mail, which mail providers it supports, how it disambiguates multi-item orders, and whether any provider blocks it are unknown.[^F0017]

### Read the return policy

Parcelbot's help centre states that it reads the merchant's return policy before moving forward.[^F0006] The archived returns skill adds that policy review comes before making any promise to the user.[^F0011] How Parcelbot locates or parses merchant policies, whether it uses a browser or structured fetch, and which merchants block it are unknown.[^F0017]

### Approve and submit the return

Parcelbot's help centre states that it asks for user approval before submitting a return to the merchant.[^F0001] The archived returns skill describes asking once before submission and barring duplicate submissions while a return might already exist.[^F0012] Two forum posts from 14 October 2026, captured from one thread by one researcher, show a failure mode at this gate. User tallgrass reported asking to return a blue jacket and having Parcelbot submit the entire order, which support fixed in a day after the user noticed.[^F0014] User m_okafor reported the same problem a month earlier: "The approval screen only showed the order number, not the items, so I approved without seeing what it would send back."[^F0003] Hiding line-item selection at approval likely permits unintended full-order returns on multi-item orders.[^F0019] Which merchant connectors or browser automation submit the return, and which merchants block submission, are unknown.[^F0017]

### Confirm completion and obtain the label

The archived returns skill describes waiting for the merchant's email instead of treating a loaded confirmation page as a finished return.[^F0013] Parcelbot's help centre states that once the merchant sends a label, Parcelbot forwards it to the user and offers to book a courier.[^F0007] How Parcelbot handles QR drop-off codes, delayed labels, rejected returns, or merchant portals that never email a label is unknown.[^F0017]

### Book the courier collection

Parcelbot's help centre states that Parcelbot can book collections with two carriers and does not book until the user confirms the pickup address and day.[^F0008][^F0009] Combining return approval, label forwarding, and address-and-day confirmation, Parcelbot very likely separates return submission and courier booking into two user confirmation gates.[^F0018] User tallgrass wrote on 15 October 2026 that they kept using Parcelbot because "The courier booking is the part that saves me time."[^F0015] No skill file in the library documents courier booking.[^F0016] Carrier names, time-window selection, label-reference handoff, payment for paid collections, failure recovery, and carrier blocks are unknown.[^F0017]

### Calendar entry and refund follow-up

Nothing in the library shows whether Parcelbot adds the collection to a calendar, reminds the user to pack and hand over the parcel, or tracks the merchant refund.[^F0017]

## Across the products

Parcelbot is the only product documented for this errand in the library as of 1 December 2026, so cross-product comparison is not possible.[^F0017]

## What an implementer needs

Because the library holds nothing on the owner's own agent, every capability of that agent is Open. From Parcelbot's documented flow and reported failures, a builder implementing returns and courier collection could structure the errand around four controls, all marked Possible:

1. Read-only mail access to locate order confirmations and receive merchant return emails and labels.[^F0005][^F0007][^F0013]
2. A two-gate confirmation flow, where the first gate would display exact line items, quantities, merchant, and return reason before submission, and the second gate would confirm pickup address, date, and carrier once the label arrives.[^F0001][^F0003][^F0009][^F0014][^F0018][^F0019]
3. Idempotent submission tracking that would record an in-flight return per order item and refuse retries until a merchant email confirms or rejects the filing.[^F0012][^F0013]
4. Strict prompt-injection isolation for merchant pages, emails, and external skill texts, because an archived skill for this errand contained an embedded injection attempt.

## Open questions

1. Which two carriers Parcelbot integrates with, and whether it uses carrier APIs or browser automation.
2. Whether Parcelbot updated its approval screen after October 2026 to display line items.
3. How Parcelbot behaves when a return requires paid shipping, a printerless QR code, or a partial refund adjustment.

## Not found

As of 1 December 2026, no stored skill file covers courier booking.[^F0016] The library holds no evidence on carrier identities, connectors or sign-ins beyond mail lookup, merchant or carrier blocks, calendar scheduling, refund follow-up, or any observed end-to-end run.[^F0017]
