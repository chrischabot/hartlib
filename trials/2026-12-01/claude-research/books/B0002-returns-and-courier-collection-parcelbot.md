# Returns and courier collection: Parcelbot

Kind: study. Study type: capability study.
Subjects: Parcelbot; returns and courier collection. Inquiry: I0001. Date: 2026-12-01. Written by: claude, Claude.

## Abstract

Parcelbot is a fictional personal agent that arranges product returns and courier collections, and its own help centre says it exists only to test the Hartlib handbook.[^F0024]
Its vendor describes a return gated at two points: Parcelbot asks before it submits the return to the merchant, and it books a courier only once the user has confirmed the address and the day.[^F0001][^F0007]
That it asks at each of those two commitments, and not once for the whole errand, is an inference held as likely.[^F0021]
Ahead of the first approval, the help centre says, Parcelbot finds the order in the user's mail and reads the merchant's return policy.[^F0005]
An archived copy of its returns skill, of unconfirmed provenance, adds two safeguards the help centre omits: no second submission while a return may already exist, and the merchant's email as the signal that the return went through, where a loaded confirmation page is not.[^F0012][^F0013]
That skill ends at the merchant's email and has no courier step, so the courier half of the errand rests on the vendor's page alone.[^F0014]
Two forum users reported on 14 October 2026 that Parcelbot filed a return for a whole order when one item was meant, and one of them said the approval screen showed the order number and not the items.[^F0015][^F0017][^F0003]
No first-hand account of a complete run is held.[^F0023]
The two carriers are not named, the means of booking is not stated, and nothing says what Parcelbot does once a collection is booked.[^F0019][^F0020]

## The errand

The user names an item and wants it returned: the merchant has accepted the return, the label is in the user's hands, and a courier is booked for an address and a day the user chose. Parcelbot's documented errand ends there. Whether it records the collection in a calendar, tracks the parcel or follows up on the refund is not stated in anything the library holds.[^F0020]

## The steps

| Step | What Parcelbot is said to do | Approval | Rests on |
|---|---|---|---|
| Find the order | Locates the order confirmation in the user's mail | none stated | vendor[^F0005], skill[^F0009] |
| Read the policy | Reads the merchant's return policy before committing to anything | none stated | vendor[^F0005], skill[^F0010] |
| Approve and submit | Asks the user once, then submits the return to the merchant | asks | vendor[^F0001], skill[^F0011] |
| Confirm the return | Waits for the merchant's email and does not resubmit meanwhile | unknown | skill only[^F0012][^F0013] |
| Pass on the label | Forwards the merchant's label to the user | none stated | vendor[^F0006] |
| Book the courier | Offers to book, and books after the user confirms address and day | asks | vendor only[^F0006][^F0007] |
| After the booking | unknown | unknown | not found[^F0020] |

"Vendor" is the help-centre page as captured on 20 November 2026, and "skill" is the archived returns skill, whose provenance is unconfirmed and whose statements are source claims until something independent corroborates them.

## Finding the order and reading the policy

The preparatory work is unattended, and both sources agree on it. The help centre says that when asked to return an item, Parcelbot "finds the order in your mail and reads the merchant's return policy".[^F0005] The archived skill gives the same two steps in the same order, starting from the order confirmation in mail, and places the policy reading ahead of any commitment made to the user.[^F0009][^F0010] Mail is the only connector either source names. Neither says what Parcelbot does when the policy does not allow the return.[^F0025]

## Approval and submission

Submission to the merchant is the first gated action, and a single approval covers it. The help centre says Parcelbot "asks for your approval before it submits a return to the merchant", and the archived skill has the agent ask once and then submit.[^F0001][^F0011] How the return reaches the merchant, whether through a web form, an API or mail, is not stated.[^F0025]

The vendor does not say what the approval shows the user, and the only evidence on that point is unfavourable. A forum user, m_okafor, wrote on 14 October 2026 that "the approval screen only showed the order number, not the items, so I approved without seeing what it would send back".[^F0003] In the same thread another user, tallgrass, reported asking for one jacket to be returned and finding the return filed for the whole order, and m_okafor said the same had happened to them the month before.[^F0015][^F0017] The two accounts likely describe one failure: a return scoped to the order instead of the item, passing an approval that did not show the scope.[^F0022] Two posts in one thread establish that it happened and nothing about its frequency.

Parcelbot did not catch the error in either account. Tallgrass wrote that support "fixed it in a day but I had to notice it myself".[^F0016]

## Knowing the return was accepted

The archived skill treats submission as unconfirmed until the merchant says otherwise, and it is the only source that addresses the point. It does not count a loaded confirmation page as a completed return and makes the merchant's email the signal of completion.[^F0013] It also rules out a second submission for as long as a return for the order may already exist, which makes the step idempotent when the first attempt's outcome is unclear.[^F0012] The help centre is silent on both, so these are source claims from a specimen of unconfirmed provenance.

## The label and the courier

The courier is a second, separately confirmed action, and the vendor's page is the only evidence for it. The help centre says that once the merchant sends a label, Parcelbot "forwards it to you and offers to book a courier", and that it "does not book a collection until you have confirmed the address and the day".[^F0006][^F0007] Parcelbot therefore makes the booking itself, after an offer and a confirmation of two particulars. It can book with two carriers, which the page does not name, and how it books with them is not stated.[^F0008][^F0019]

The archived returns skill has no step for the label, the courier or the collection, so nothing held shows how the courier stage is instructed, how it fails, or whether a carrier refuses the agent.[^F0014][^F0025] The one user comment on this stage is favourable: tallgrass, after the misfiled return, wrote "Still using it though. The courier booking is the part that saves me time."[^F0018]

## Across the products

Parcelbot is the only product the library holds for this errand, so there is nothing yet to compare it with.

## What an implementer needs

The steps above require read access to the user's mail, for the order confirmation, the merchant's label and the merchant's confirmation; the means to read a merchant's return policy and to file a return with that merchant; and a way to book a collection with at least one carrier.[^F0005][^F0006][^F0013] The library does not say how Parcelbot does the second or the third.[^F0019][^F0025]

Four safeguards follow from the evidence, and each is a design the owner's agent could adopt:

- An approval gate before each commitment to a third party, which here means one before the merchant submission and one before the courier booking, with the reading of mail and policy left unattended.[^F0021]
- A courier confirmation that names the address and the day, since those are the two particulars the vendor says Parcelbot will not book without.[^F0007]
- An idempotency rule on submission: no resubmission while a return for the order may already exist.[^F0012]
- A definition of done that waits for the merchant's own message and does not accept a loaded confirmation page.[^F0013]

One further safeguard is a Possible statement about the owner's agent, offered as the researcher's view: its approval prompt would do well to list the items the return will send back, beside the order number. The forum accounts describe exactly the failure such a prompt would expose before submission, and the same mechanism would be at work in any agent whose approval names only the order.[^F0003][^F0022]

Nothing in the library describes the owner's agent, so what it does today is Open.

## Open questions

What Parcelbot's approval prompt is designed to show remains unsettled: the vendor does not say, and one user's account says it showed the order number alone.[^F0003] Whether that behaviour persisted after October 2026 is unknown. The archived skill's authenticity is unconfirmed, and no courier skill is held to set beside it.[^F0014]

## Not found

The names of the two carriers and the means of booking with them.[^F0019] How a return is submitted to a merchant, what happens when the policy does not allow it, and whether any merchant or carrier refuses Parcelbot.[^F0025] Anything Parcelbot does after the collection is booked, including the refund.[^F0020] A first-hand account of a complete run.[^F0023]
