# Parcelbot returns and courier collection

Kind: study. Study type: capability study.
Subjects: Parcelbot. Inquiry: I0001. Date: 2026-12-01. Written by: codex.

## Abstract

Parcelbot's help centre describes two user checkpoints: approval before the merchant return is submitted, then confirmation of the pickup address and day before the courier is booked.[^F0016]
A forum account describes a whole-order return submitted in response to a request for one item. Another participant reported that the approval screen omitted the items.[^F0014][^F0003]
The archived skill describes duplicate-submission precautions and merchant email confirmation. Its provenance and runtime behaviour remain unverified.[^F0012][^F0013]

## The errand

The user wants to return specific items and have a courier collect the parcel. For an implementation, the return is submitted once the merchant confirms it, and collection is booked once the carrier confirms the pickup. The fixture documents the approval points but leaves the carrier's confirmation contract open.[^F0016][^F0018]

## The steps

1. Find the order in mail and read the merchant's return policy.[^F0005][^F0006]
2. Get approval and submit the return to the merchant.[^F0001]
3. Receive and forward the merchant's label, then offer collection.[^F0007][^F0008]
4. Confirm the pickup address and day with the user, then book the courier.[^F0009]

## Step by step

### Order and policy

The help centre describes mail lookup and a policy check. How Parcelbot identifies the exact line item, evaluates return eligibility, or handles authentication is open.[^F0005][^F0006][^F0020]

### Merchant request and receipt

The help centre documents approval before submission. The unverified archived skill describes one approval for this step, withholding repeat submission while a return may exist, and waiting for merchant email as evidence of submission success.[^F0001][^F0011][^F0012][^F0013]

A forum participant reported that Parcelbot filed a whole-order return after a request to return one jacket. Support corrected the scope in a day after the participant noticed. Another participant reported seeing only the order number on the approval screen.[^F0014][^F0015][^F0003]

### Return label

The help centre says Parcelbot forwards the label after the merchant sends it and offers to arrange a courier. The document leaves the handling of label alternatives open.[^F0007][^F0008][^F0020]

### Collection

The help centre says Parcelbot can book with two carriers and requires the user to confirm the pickup address and day before it books. Carrier identity, booking interfaces, and the evidence Parcelbot accepts for a successful booking remain open.[^F0009][^F0010][^F0018]

## Across the products

The fixture covers Parcelbot alone. It contains no independent account of an entire successful return and collection.[^F0019]

## What an implementer needs

One approval for the exact merchant return and a later confirmation for collection fit the documented flow. Showing the merchant, order, line items and quantities at the first checkpoint would make an accidental whole-order return easier to detect. The second checkpoint can show the address and day, plus the window or cost if a carrier supplies them.[^F0016][^F0017]

A possible implementation would persist the merchant and carrier operations separately, with a merchant return reference and a carrier booking reference when available. On an ambiguous submission or booking, reconcile against the provider before retrying. This extends the archived skill's merchant-side duplicate precaution to the carrier booking. Treat the carrier's receipt as the transition to booked and give the user the label and pickup details.[^F0012][^F0013][^F0018]

## Open questions

The study leaves the exact merchant and carrier adapters, sign-ins, eligibility rules, pickup selection and booking receipt unspecified. No evidence identifies blocked merchants or carriers.[^F0018][^F0020]

## Not found

The fixture does not document carrier names, collection failures and retries, cancellation or rescheduling, calendar entries or refund follow-up.[^F0018]
