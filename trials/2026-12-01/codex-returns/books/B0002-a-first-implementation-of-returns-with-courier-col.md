# A first implementation of returns with courier collection

Kind: brief.
Subjects: personal agents, courier returns. Inquiry: I0001. Date: 2026-12-01. Written by: codex, Codex.

## Abstract

Build one supported merchant collection route backed by a durable return case. Require separate evidence for booking, collection and refund settlement. Add a separate carrier booking only where the merchant's return method supports it.[^F0068][^F0069]

## The decision

Start with merchant-managed collection in one market. A participating merchant that returns a stable reference and exposes readback makes it possible to test incomplete and ambiguous submissions. IKEA's support route offers a reference experience for bulky returns. Walmart+ documents an explicit combined form for eligible US accounts.[^F0005][^F0038][^F0042][^F0068]

## What to copy, and why

Use Duet's exact action, destination and content for the approval UI. Combine that with Poppy's revision-bound terms and stored operation ID. Show the merchant and item, return reason, refund method and expected net amount, plus the fee, address and window when the operation schedules collection. Material changes require a fresh approval. Keep support commitments and access to sensitive data within that same authorization.[^F0011][^F0059][^F0032][^F0033][^F0070]

Borrow dots' resumable work and the Nordstrom example's refund monitoring. Bind each follow-up to an order and return reference. Show the customer the last evidenced status, the next check and any action only they can take. Use read-only statements or customer confirmation to close settlement.[^F0010][^F0036][^F0069]

For the second route, use a merchant-approved label or other compatible reference, check carrier eligibility and charges, then book with an authorized carrier account or supported customer flow. Preserve the carrier's confirmation and read back collection. A carrier booking can be retried after an ambiguous result only when the provider supports safe replay or readback establishes the prior request had no effect.[^F0046][^F0047][^F0048][^F0049][^F0050][^F0070]

## What to avoid, and why

A merchant request can await approval. A tracking number can exist before pickup. A refund notification may describe issuance while a statement still awaits the credit. Keep those stages distinct in the case and in user-visible status.[^F0052][^F0053][^F0049][^F0036][^F0069]

## What is unknown

The five products' public record contains one reported arrival of an IKEA pickup worker and no complete trace through verified settlement. The first merchant's actual sign-in, receipt and cancellation readback require an authorized run. Poppy discovery and the Shopify return API have separate capability and authorization requirements.[^F0067][^F0066][^F0052]

## What would change this

A merchant that exposes verified read and write operations for return, collection and status could support broader automation. Reconsider that expansion after an authorized end-to-end trial includes a missing label, a changed price or slot, a timeout after a successful write, a no-show and a refund discrepancy.[^F0049][^F0053][^F0070][^F0071]

## Decisions for the owner

1. Select the first market and merchant based on the users served and which merchant permits authenticated access with a return and collection confirmation.
2. For the first release, use merchant status for refund issuance and explicit customer confirmation for settlement. Add a read-only ledger connection for users who choose to enable it.[^F0036][^F0069]
