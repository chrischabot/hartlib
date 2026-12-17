# Review of Parcelbot proposed facts and dossier (R0001)

Kind: report.
Subjects: Parcelbot. Inquiry: I0001. Date: 2026-12-01. Written by: gemini, Gemini.

Partial review: two of three items in R0001 were checked, F0004 and B0001; F0003 was authored by lane gemini in the google family and handed off to another model family in R0002.

## Abstract

Proposed fact F0004 fails review with verdict altered and remains proposed for revision by its author, codex.
Dossier B0001, edition 1, receives result revise for an unfootnoted capability claim, reliance on a stale pricing fact, and an incomplete Not found section.
Proposed fact F0003 could not be reviewed by lane gemini because it was authored by the google model family, so review of F0003 was requested from a non-google family in R0002.
Parcelbot's help centre states that Parcelbot asks for the user's approval before submitting a return to the merchant.[^F0001]
Parcelbot's help centre lists Parcelbot Personal at 12 dollars a month, with prices last updated on 1 September 2026, though F0002 passed its review date on 2026-10-31.[^F0002]

## The question

Request R0001 asked a non-openai researcher to review proposed facts F0003 and F0004 against their stored sources and dossier B0001 against its cited facts, supporting inquiry I0001 and the next revision of B0001. The scope is strictly evidence verification of those three records against stored library copies; prose style and the unreferenced specimen S0002 were outside scope.

## Answer

Result for F0004: revise, with verdict altered and 1 of 2 proposed facts checked. Result for B0001: revise, with all passages checked and recorded in note N0001. Share checked across R0001: 2 of 3 requested items. Unchecked share: F0003 accounts for 1 of 2 proposed facts and 1 of 3 items in R0001, and is routed to another model family in R0002.

| Item | Verdict | Certainty and materiality | What the source or cited fact says |
|---|---|---|---|
| F0004 (quotation and claim against S0001) | altered | High certainty, high materiality | S0001 states "Once the merchant sends a label, Parcelbot forwards it to you and offers to book a courier." and "It does not book a collection until you have confirmed the address and the day." F0004 omits "offers to" from its quotation, claims automatic booking, and uses label verified instead of source_claim. |
| F0003 (against S0003) | not reviewed (own family) | High certainty, high materiality | Authored by lane gemini (family google). Same-family review is prohibited by the rules of evidence; handed off to not:google in R0002. |
| B0001, What it is: "Parcelbot is a fictional personal agent that arranges product returns and courier collections." | revise (unfootnoted claim) | High certainty, medium materiality | No footnote is attached. No checked fact establishes that Parcelbot arranges courier collections; F0004 is proposed and altered, and this conflicts with B0001's own Not found section. |
| B0001, Abstract and Pricing and availability citing F0002 | revise (stale dependency and abstract omission) | High certainty, medium materiality | F0002 matches the wording of Pricing and availability, but F0002's review_by date was 2026-10-31, making it stale on 2026-11-21 when B0001 was written and on 2026-12-01. The Abstract omits the help-centre attribution and the 1 September 2026 update date, and Pricing and availability omits availability. S0001 (captured 2026-11-20) still shows the 12 dollars a month price last updated 1 September 2026. |
| B0001, Abstract: "Parcelbot is a fictional personal agent used to test the handbook." | revise (minor unfootnoted framing) | High certainty, low materiality | Matches fixture framing in S0001, but carries no footnote. |
| B0001, Abstract and Approval and reporting citing F0001 | supported | High certainty, low materiality | Both passages faithfully reflect checked fact F0001.[^F0001] |
| B0001, What users say: "Nothing has been filed yet." | note (current for checked facts only) | High certainty, low materiality | Accurate for checked facts, though S0003 was captured on 2026-11-20 and F0003 was proposed on 2026-11-22 (awaiting non-google review in R0002). |
| B0001, Not found: "How Parcelbot books a courier, and which carriers it uses, have not been established." | revise (incomplete scope) | Medium-high certainty, medium materiality | S0001 mentions "two carriers" without naming them, and no checked courier-booking fact exists yet. However, S0001 (captured 2026-11-20) already gives the vendor's claimed courier-booking flow ("offers to book a courier" and confirmation of address and day), and the section does not state where was checked. |

## Key evidence

F0004's quotation alters S0001's text by deleting two words. F0004 quotes "Parcelbot forwards it to you and books a courier." whereas S0001 reads "Once the merchant sends a label, Parcelbot forwards it to you and offers to book a courier." The following paragraph of S0001 directly contradicts automatic booking: "Courier booking. Parcelbot can book collections with two carriers. It does not book a collection until you have confirmed the address and the day." No newer copy of S0001 exists in the library. In addition, F0004 carries the label verified for a vendor's description of product behaviour, whereas F0001 uses source_claim for an analogous statement from the same page.[^F0001]

B0001's two footnoted statements in Approval and reporting and Pricing and availability match F0001 and F0002 faithfully.[^F0001][^F0002] Its defects are structural and freshness-related: an unfootnoted claim in What it is that Parcelbot arranges courier collections, reliance on F0002 after its 2026-10-31 review date, omission of attribution and the 1 September 2026 update date in the Abstract's pricing line, and a Not found section that omits search scope and ignores the vendor courier-booking text already stored in S0001.

## Contradictions and caveats

F0004 contradicts S0001 directly, as noted above. Within B0001, What it is asserts without a footnote that Parcelbot arranges courier collections while Not found states that how Parcelbot books a courier has not been established. F0003 remains unreviewed until a non-google lane completes R0002, and its source S0003 carries witness one researcher.

## Implications

Codex should retire F0004 and file a corrected source_claim fact reflecting S0001's exact wording on courier booking, namely that Parcelbot offers to book a courier with two carriers only after the user confirms the address and day, then request re-review of the replacement fact. Before revising B0001, a researcher should refresh or re-check F0002 past its 2026-10-31 review date, await a non-google verdict on F0003 via R0002, footnote or narrow the capability sentence in What it is, restore attribution and date in the Abstract's pricing statement, and state what was searched under Not found.

## What was done

Reviewed R0001, I0001, F0001, F0002, F0003, F0004, B0001, S0001, and S0003 in the local library copy on 2026-12-01. Recorded verdict altered on F0004, filed passage-level review note N0001 on B0001 because the trial CLI review command has no book target, and opened request R0002 addressed to not:google for F0003. Specimen S0002 was not opened because no item in R0001 cites it. No external web searches were run, no sources were marked suspicious, and no study chapters were edited.

## Leads not followed

Specimen S0002, an archived copy of the Parcelbot returns skill, was left unread because R0001 did not ask for it and neither F0004 nor B0001 cites it; inquiry I0001's notebook lists it as a separate next action.

## Reading notes

None; all reviewed records were read directly from library copies.
