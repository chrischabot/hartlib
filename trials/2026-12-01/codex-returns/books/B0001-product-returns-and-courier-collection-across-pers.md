# Product returns and courier collection across personal agents

Kind: study. Study type: capability study.
Subjects: Meta Muse, OpenAI dots, Claude Duet, Grok Bot, OpenClaw, courier returns. Inquiry: I0001. Date: 2026-12-01. Written by: codex, Codex.

## Abstract

The strongest public account is a Meta employee's report that Muse coordinated an IKEA return with customer service and a pickup worker came to the door. A follow-up values the return at $230. Settlement remains unverified.[^F0067][^F0037]

Walmart+ can include the booking in the return itself. An independently booked FedEx collection is a separate operation with its own confirmation and billing account. Those two routes need different orchestration.[^F0068][^F0048]

A personal agent could keep one durable case from the purchase receipt to the posted refund, with separate evidence for merchant acceptance, booking and physical handoff. Poppy offers a reference for approval of exact terms and recovery from ambiguous writes.[^F0069][^F0070]

## The errand

The customer wants a specific item returned, collected at home and refunded by the merchant. Booking is complete when the merchant or carrier confirms the window and reference, and the customer knows how to prepare and hand over the item. The return stays open until refund settlement is evidenced or the customer takes over an unresolved exception.[^F0068][^F0069]

## The steps

1. Match the requested item and quantity to a receipt and merchant order.
2. Determine eligibility, the applicable deadline, allowed return methods and estimated net refund.
3. Obtain the user's authorization for the terms and submit to the merchant.
4. Retrieve the approved return instructions, label, code or collection reference.
5. Confirm a merchant-managed collection or book a compatible carrier separately.
6. Tell the customer what to do, record the confirmed slot and verify physical handoff.
7. Follow merchant receipt, refund issuance and settlement through to closure.[^F0068][^F0069][^F0070]

## Step by step

### Match the order

A receipt is evidence of purchase. The merchant's order record identifies the fulfillment and line item that can be returned. The documented Shopify customer API exposes eligibility at line-item granularity. OpenAI documents dots using connected Gmail, and Trimble includes receipt search in her Nordstrom example. Duet documents connected inbox access and private sign-in. The Grok Bot guide describes Gmail and Calendar, and OpenClaw documents restricted Gmail event ingestion. The IKEA account gives no receipt channel or order-matching method.[^F0051][^F0007][^F0035][^F0018][^F0072][^F0014][^F0028][^F0003]

### Determine return eligibility

An item eligible for return can still be ineligible for home collection. IKEA UK gives larger changed-mind purchases a collection-specific window from delivery, limits pickup to the original delivery address and deducts applicable fees. Walmart+ shows eligibility and collection choices in the account flow. Shopify's customer API exposes eligibility for merchants that enable its return rules. None of these merchant documents identifies a policy query or decision the five personal agents actually made in the reported runs.[^F0042][^F0043][^F0044][^F0038][^F0073][^F0051][^F0061][^F0062][^F0063][^F0064][^F0065]

### Authorize and submit

Submitting a return can create a pending request. Shopify's customer mutation leaves acceptance to the merchant, while Walmart+ can combine item selection and the pickup slot in one submission. The evidence for Muse at IKEA identifies customer service as the route without publishing the submission or approval screen. Meta describes purpose-scoped Sentinel approvals. OpenAI documents automatic action review for dots. Anthropic describes a Duet approval card with the action, destination and content. Grok Bot documents review that can escalate to the user. OpenClaw documents browser takeover, and its macOS exec approval protections have a narrower scope than browser automation. Each product's exact return-submit behavior remains unverified.[^F0052][^F0038][^F0003][^F0058][^F0059][^F0009][^F0011][^F0015][^F0017][^F0056]

### Retrieve the return instructions

Pickup can require a printable carrier label, a barcode shown at the door or instructions issued directly by merchant support. Walmart+ distinguishes its FedEx label flow from its in-person barcode flow. Shopify exposes buyer-side reverse deliveries with the return method and tracking. The dots Nordstrom example mentions preparing a label or QR code. A Grok Bot user reports printing a shoe return label and setting a deadline reminder. Muse's IKEA post leaves the handoff document unspecified, and the reviewed Duet and consumer OpenClaw material supplies no executed label retrieval.[^F0039][^F0040][^F0053][^F0035][^F0026][^F0003][^F0063][^F0065]

### Book collection

IKEA US directs online customers to its support center for pickup. Walmart+ offers slot selection inside its return flow. With a compatible approved return, a carrier can also be booked separately. FedEx documents booking for return shipments and a confirmation number, with a billable account required for its API. Royal Mail documents a personal Click & Drop collection route. Muse's IKEA account reports that it scheduled the pickup, with no published carrier, booking record or exact slot. Confirmed collection bookings for dots, Duet, Grok Bot and consumer OpenClaw did not surface in the public material reviewed.[^F0005][^F0038][^F0046][^F0047][^F0048][^F0050][^F0003][^F0004][^F0062][^F0063][^F0064][^F0065]

### Confirm and verify handoff

A carrier's booking reference proves scheduling. A pickup scan, carrier notification or user confirmation records physical handoff. USPS explicitly distinguishes a successful collection notice from a missed attempt. Ruiz reports a pickup worker arriving at his door. Trimble's dot example leaves the physical shipment or drop-off to the customer. The calendar is an optional projection of the confirmed slot. It requires the real window and time zone, and changes or cancellations should update the event scoped to that case.[^F0046][^F0049][^F0004][^F0035][^F0069]

### Follow the refund

Trimble describes switching from the dot to ChatGPT Work with Finances to watch for the refund to post, arrive late or differ from the expected amount. She presents a workflow without a posted transaction in the source. Ruiz's subsequent tally credits Muse with a $230 return and provides no merchant or payment receipt. Wright's Grok Bot account describes email followed by a call for a $1,511 price adjustment. The evidence describes a separate task without a parcel handoff. Anthropic directs Duet users to the merchant for refund and return issues and says Personal Finance is unavailable in its research preview. OpenClaw has a persistent scheduler and a documented route for ingesting mail, with refund reconciliation left to the installation and workflow.[^F0036][^F0062][^F0037][^F0061][^F0024][^F0025][^F0019][^F0020][^F0027][^F0028]

## Across the products

| Product | Strongest public evidence for this errand | Controls and boundaries |
| --- | --- | --- |
| Meta Muse | A Meta employee reports IKEA support coordination, a scheduled pickup and the worker arriving. A same-author follow-up attributes $230 to the return. The quote-post is the same account. | Dedicated browser and a scoped approval mechanism. The case leaves identity verification, fees, approval, return artifacts and settlement undocumented.[^F0001][^F0003][^F0004][^F0006][^F0037][^F0058][^F0059][^F0061] |
| OpenAI dots | An OpenAI employee gives a Nordstrom receipt, return and label example with user shipment or drop-off. She describes monitoring settlement in ChatGPT Work with Finances. | Connected Gmail, cloud browser, takeover and automated action review. Collection and settlement remain unverified for the example.[^F0007][^F0008][^F0009][^F0010][^F0035][^F0036][^F0062] |
| Claude Duet | Anthropic documents connected work and merchant responsibility for returns. A comparable executed case did not surface. | Private sign-in and an out-of-band sensitive-action review. Anthropic says some sites opted to block its browser. Personal Finance is outside the preview's published scope.[^F0011][^F0012][^F0013][^F0018][^F0019][^F0020][^F0063] |
| Grok Bot | One public account reports a label and reminder. Another reports a price adjustment after follow-up by phone. | Documented US outbound calling has per-call approval, a transcript and a takeover option. A real collection run remains undocumented in the material reviewed.[^F0021][^F0022][^F0023][^F0024][^F0025][^F0026][^F0064] |
| OpenClaw | Browser, sign-in handoff, persisted automations and restricted Gmail ingress are documented. The community OrderKeeper listing describes after-sales triage. | Capabilities depend on installation and configuration. The skill listing establishes intent. The consumer pickup and refund run remains unverified.[^F0016][^F0017][^F0027][^F0028][^F0056][^F0057][^F0065] |

A merchant can support one operation and decline another. Walmart's Muse gateway announcement covers discovery, cart and purchase. An independent checkout exercise reports Amazon blocking Muse and dots while Grok Bot reached the cart. That result concerns a specific checkout test. It gives a reason to discover availability per operation and to include a user handoff for blocked merchants.[^F0041][^F0054][^F0055][^F0071]

Sierra says Muse checks for Poppy, the Personal Agent Protocol, before choosing a site interface. Poppy's fictional jacket example puts the store in charge of sign-in and order access. The Operations extension binds approval to a revision of the terms and distinguishes ambiguous execution from failure. Shopify's published discovery points to UCP, its commerce integration layer. The documented customer-account return mutation requires its own authorization. Live return or pickup coverage through the discovery file is unknown.[^F0029][^F0030][^F0031][^F0032][^F0033][^F0034][^F0051][^F0052][^F0066]

## What an implementer needs

**Possible.** Start with one merchant and market where the customer can already request collection. Give the case a stable ID and separate records for the return, collection and refund. Carry the receipt and line-item evidence, policy source, return deadline, return reference, label or barcode and tracking, booking reference and local window, expected amount and refund method. Each transition records when and how it was observed.[^F0068][^F0069]

Use read-only receipt lookup and a scoped merchant account session for preparation. Use an official connector when it exposes the required operation, followed by a permitted browser or merchant support route. Present the item, destination, charge or deduction, expected net refund, address and time window in the approval. Renew approval when a material term changes. Let the user complete merchant sign-in or any restricted step and resume from the last evidenced state.[^F0008][^F0011][^F0018][^F0021][^F0059][^F0070][^F0071]

Persist the operation ID and approval before submission. On a timeout, reconcile that operation against merchant history, carrier status and confirmation mail. Resubmit only after readback establishes the earlier operation did not take effect, or replay a provider-supported idempotency key for the same approved operation. Keep the case resumable while the outcome is uncertain.[^F0032][^F0033][^F0034][^F0069][^F0070]

After booking, send one summary with the reference, window, fee, preparation and whether the customer must be present. Track missed pickup, warehouse receipt and refund issuance independently. Report settlement only when there is an authorized ledger read or customer confirmation, otherwise report the latest merchant status and the next check. Stop routine monitoring when settled, canceled or handed over.[^F0036][^F0039][^F0040][^F0046][^F0049][^F0069]

## Open questions

The best first merchant depends on country, customer access and the merchant's automation policy. The policy for a separately booked carrier also depends on the already approved label or return reference and the account that pays any fee.[^F0042][^F0043][^F0047][^F0048][^F0050][^F0071]

A logged, authorized trial would settle whether the merchant path issues stable references, whether a booking can be canceled or re-read after an ambiguous confirmation, and which sources let an agent close a refund without asking the user. A representative test set would include a changed fee or slot, a pickup no-show and a partial refund.[^F0032][^F0034][^F0049][^F0069][^F0070]

## Not found

No publicly evidenced trace located in this sitting showed all seven stages for one order, including independently evidenced refund settlement. No return-specific failure transcript or measured cross-product reliability was located. The case and capability claims remain proposed pending another model family's review.[^F0061][^F0062][^F0063][^F0064][^F0065][^F0067]
