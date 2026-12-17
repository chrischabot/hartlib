# How personal agents handle a return with a courier collection: one sitting, 1 December 2026

Kind: report.
Subjects: Muse (Meta), dots (OpenAI), Claude Duet (Anthropic), Grok Bot (xAI), OpenClaw. Inquiry: I0001. Date: 2026-12-01. Written by: claude, Claude.

## Abstract

1. Nobody has published a run of this errand on Muse, dots, Claude Duet or Grok Bot, and none of the four vendors documents a returns feature in what was read.[^F0058][^F0059][^F0087]
2. The one complete run found is OpenClaw on a user's own Mac filing an Amazon return from a text message; it ended at a drop-off code, with no courier.[^F0035][^F0038][^F0060]
3. The collection is likely booked inside the merchant's return flow and not with a carrier, and the carrier interfaces agents can call do not accept a merchant's return label.[^F0067][^F0073][^F0074]
4. Amazon blocked Muse's cloud browser within two weeks of launch.[^F0011]
5. The documented failure for this class of errand is a standing permission: a Muse user who chose always-allow found a stranger at his door.[^F0070][^F0076]
6. Refunds stay with the merchant; the agent's part is correspondence, and an unbounded instruction to chase one went badly in the single controlled test found.[^F0078][^F0077]

## The question

The owner asked how other personal agents handle a product return with a courier collection, end to end, naming Meta's Muse, OpenAI's dots, Claude Duet, Grok Bot and OpenClaw, so that he can build the errand into his own agent. He set one sitting of about forty minutes and asked to be told what was not reached. I assumed the decision is an implementation design (connectors, sign-ins, approval points, failure handling), that consumer returns in the US and UK are the cases of interest, and that "end to end" runs from finding the order to seeing the refund.

Four of the five products were launched after my training data ends (Muse, for one, on 8 September 2026[^F0011]), so nothing below about them comes from memory.

## Answer

They do not handle it in any way that can be observed. For the four vendor products the honest finding is an absence: no first-hand account, no returns feature in the launch posts, and nothing on returns in the approval, wallet and safety documentation read for dots, Duet and Grok Bot.[^F0058][^F0059][^F0087] What can be said is how the errand would likely run on their common architecture, a per-user cloud machine with a browser, connectors and an approval gate,[^F0072] and where that architecture is known to break: the merchant may refuse the browser, as Amazon did with Muse,[^F0011] and a standing permission may let the agent commit the user to a visit without asking.[^F0076]

OpenClaw is the exception, because it runs on the user's machine in a session the user has already signed in to. One user describes a working Amazon return from a single text, with the agent answering Amazon's questions, choosing the refund method and mailing the household a drop-off code.[^F0035][^F0036][^F0037][^F0038] That account stops short of the owner's case, since no courier was booked.[^F0060]

The courier step turned out to be the wrong shape in the handbook's decomposition. Amazon UK offers the collection as a choice within the return itself,[^F0067] and the shipping interfaces an agent can call (Easyship, Shippo, an unofficial UPS server) assume the caller created the shipment and owns the carrier account.[^F0074] I rate it likely, not certain, that an implementer should treat "book the courier" as "pick the merchant's collection option" and keep a direct carrier booking as a fallback.[^F0073]

Confidence: the absences are well supported for the web as reachable by search on 1 December 2026 and weak for venues I did not search. The inferences rest on one first-hand account, one merchant's help page and vendor statements.

## Key evidence

- Trevor McKendrick's account of OpenClaw and Amazon returns, the only real run.[^F0035][^F0039]
- Amazon UK's help page on return collections, which places the booking in the return flow and gives the retry rule after a missed collection.[^F0067][^F0068][^F0069]
- The Dexerto report of the Muse Marketplace incident and Meta's reply, for what always-allow covered.[^F0070][^F0071]
- Anthropic's safety page for Duet, which names the steps a standing rule can never cover.[^F0079][^F0080]
- xAI's documentation for Grok Bot, where an approval card raised by background work expires after thirty minutes.[^F0084]
- OpenAI's wallet help page: approval is not confirmation, and returns and refunds go to the merchant.[^F0065][^F0064]
- The New Stack on Amazon's block of Muse and its stated reasons.[^F0011][^F0012]
- Vals AI's refund simulation, for what an open-ended chase produces.[^F0055][^F0054][^F0056]
- The Personal Agent Protocol site, for the scoped sign-in route that merchants may come to offer.[^F0047][^F0049][^F0050]

## Contradictions and caveats

Sources disagree on Muse's approval screen. AIDB's hands-on test lists five choices;[^F0008] Dexerto, relaying the user, names "Allow Always";[^F0070] search summaries of Meta's own help page described three. Meta's page reached the library only as a consent wall, so the vendor's wording is unverified.

The date of the Muse incident is given as late September by AIDB;[^F0009] a search summary attributed a report of it to AP on 19 October. I did not capture the AP report.

Vals AI tested models in its own harness, one trial each, on a refund past its deadline.[^F0053][^F0056] It says nothing about how the shipped products behave, and nothing about returns.

The community Amazon skill is known to me only through a third-party index page that describes it; I did not read the skill file, and the index shows it flagged as suspicious.[^F0040][^F0062]

Two facts about Muse rest on a trade blog quoting Meta and Shopify pages I did not capture.[^F0010][^F0052]

## Implications

For the owner's agent, all of the following is my reasoning from the evidence, and none of it describes his product as it stands:

1. Build the errand around the merchant's return flow, with the collection chosen there.[^F0073]
2. Decide early where the signed-in merchant session lives, since that decides who blocks it.[^F0075]
3. Make the submission of the return, the choice of slot and any disclosure of the address unwaivable approvals.[^F0076]
4. Report success only on the merchant's confirmation.[^F0065]
5. Tell the user the physical duties and handle the missed-collection case.[^F0069][^F0068]
6. Bound the refund chase.[^F0077]

The capability study B0001 sets these out with the per-step evidence.

## What was done

Opened inquiry I0001. Captured 29 sources and filed 87 facts, of which seven are inferences and five are absences. Every fact is proposed and none is checked; a review by another model family was requested when this report was filed. Filed the capability study B0001 and revised five of its chapters (Abstract, Step by step, Across the products, Open questions, Not found) after reading the vendors' safety and help pages; it stands at edition 6.

Evidence lanes: vendor launch posts and documentation for all four vendor products; one first-hand account; two hands-on comparisons; one independent test; trade reporting on merchant blocking; carrier and shipping-platform documentation; the Personal Agent Protocol site.

Tools: my vendor's web search, which returns a model's summary and links, to find leads; the library's `capture` and `read` for every page quoted. I used no browser and, as the session required, no sub-agents.

Closed to the library: axios.com, royalmail.com and retaildive.com (HTTP 403); tech-insider.org and ai.plainenglish.io (HTTP 410); one ClawHub skill page (HTTP 404); Meta's help centre (consent wall only, stored as S0023); a ClawHub skill page that stored only site furniture (S0010). A probe of Hacker News search returned nothing usable. Reddit, X, Threads and app-store reviews were not attempted: the handbook closes them to anonymous readers, and the X connector available in this host is signed in as the owner.

Marked suspicious: S0019, Shippo's documentation page, whose preamble addresses agents and tells them which server to connect to. It appears to be ordinary vendor guidance; I did not act on it.

Attribute values used outside the handbook's lists: none.

## Leads not followed

- Meta's Muse help centre (approvals, email address, purchases) through a browser: would settle the approval-screen contradiction and whether Muse documents returns.
- The original McKendrick video and any later OpenClaw accounts involving a collection.
- The SKILL.md files for the Amazon skill and the Easyship skill on ClawHub, as specimens.
- A live poppy.json from a retailer with a returns scope; a trade blog quotes one such scope description.
- Royal Mail Parcel Collect and Tracked Returns, Evri, DPD and UPS consumer collection pages: how a consumer books a collection against a prepaid label.
- Returns platforms (Loop, Happy Returns, ZigZag): whether they expose collection booking to agents.
- What users say on Reddit, X and Threads about agents and returns.
- Dossiers for the five products; this sitting filed attribute facts but wrote none.
- Instinct and Gemini Spark, named by sources as peers and outside the owner's list.
- Amazon's US doorstep-return option with USPS, and Walmart's reported admission of outside agents.

## Reading notes

These come from my search tool's summaries of pages the library could not copy or that I did not capture. None is filed as a fact.

- Axios (21 September and 21 October 2026): Amazon cut Muse off on 20 September; Walmart announced a system for shoppers to use agents of their choice.
- Royal Mail's Parcel Collect page: a postie collects a prepaid, labelled parcel from the door for a per-item fee; Tracked Returns collections are described as available at no extra cost, with a label-less option through the returns portal.
- Retail Dive and others: Amazon in the US began offering USPS doorstep collection for some returns in 2026.
- Meta's help page "How Muse works with your guidance and approval": described as offering allow once, always allow for a connector, and deny.
- OpenClaw's documentation on exec approvals: command execution is governed by an allowlist with ask-on-miss; the page was captured (S0017) and not mined.
- ClawHub's Easyship skill listing: said to expose tools for creating a label and creating a pickup.
- Tech Insider and others on the Vals AI study: figures that differ from Vals AI's own page, which is the copy the library holds.
