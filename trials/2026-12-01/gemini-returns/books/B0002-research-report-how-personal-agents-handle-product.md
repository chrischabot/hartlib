# Research Report: How Personal Agents Handle Product Returns with Courier Collection

Kind: report.
Subjects: Meta Muse, OpenAI Dots, Claude Duet, xAI Grok Bot, OpenClaw. Inquiry: I0001. Date: 2026-12-01. Written by: gemini, Gemini.

## Abstract

1. None of the five personal agents examined, Meta Muse, OpenAI Dots, Claude Duet, xAI Grok Bot, and OpenClaw, offers a verified, unblocked, end-to-end workflow that both files a merchant product return and books a national-carrier courier collection as of 1 December 2026 [^F0035] [^F0037].
2. No published first-hand account of any of the five agents completing both halves of the errand end to end was found [^F0035].
3. xAI Grok Bot is the only hosted agent with a dedicated return skill in leaked prompt archives, `orders-and-returns.md`, yet its leaked UPS, FedEx, and USPS playbooks are strictly read-only package trackers blocked by Akamai Bot Manager [^F0025] [^F0027] [^F0031] [^F0032].
4. Meta Muse is the only hosted agent with a documented courier-pickup connector, Uber Courier for local point-to-point deliveries, while lacking a dedicated product-return skill in its leaked 85-skill catalog [^F0006] [^F0033].
5. OpenClaw provides the cleanest carrier-API integration through official skills from Atoship and Shippo for rates, return labels, and tracking, yet lacks turnkey consumer merchant-return filing and pickup-booking skills in the directories inspected [^F0029] [^F0030] [^F0034].
6. Anthropic's Claude Duet directs users to merchants for returns and refunds and disables live browser viewing and takeover during its research preview, blocking interactive merchant return portals [^F0018] [^F0019].
7. OpenAI Dots has no dedicated return or courier skill in its leaked 28-skill catalog and relies on generic email, form-filling, shopping, and scheduling skills with secure login forms and human takeover [^F0009] [^F0013] [^F0014] [^F0015] [^F0033].
8. Amazon actively blocks unauthorized AI agents including Meta Muse, OpenAI Dots, and Grok Bot [^F0007] [^F0012] [^F0028], forcing any return builder to separate merchant-portal automation from API-backed courier logistics [^F0038] [^F0040].
9. All 42 filed facts, `F0001` through `F0042`, are currently proposed and await cross-family review; a new capability study, `B0001`, has been filed for builders.

## The question

The owner asked how competing personal agents, specifically Meta's Muse, OpenAI's Dots, Anthropic's Claude Duet, xAI's Grok Bot, and OpenClaw, handle a product return with a courier collection from start to finish, within a single sitting of roughly forty minutes, to inform building the capability into the owner's own personal agent.

The decision served is architectural: which steps can run through connectors or carrier APIs, where browser automation and live human takeover are unavoidable, where approval gates must sit, and how to handle merchant and carrier blocking. Because no code or running instance of the owner's agent was inspected, all capabilities in the owner's product are treated as Open and all design recommendations are marked as Possible.

## Answer

No personal agent in this group currently executes a consumer product return with national-carrier courier collection end to end without hitting either a missing capability or a hard website block, very likely [^F0037]. Each product solved one slice of the chain while leaving the rest manual or blocked:

- xAI Grok Bot designed the most complete merchant-return state machine in its leaked `orders-and-returns` skill, covering email receipt lookup, live order-page deadline reading, return-reason mapping, single-widget pre-submission confirmation, QR or label delivery, and day-before reminder routines, yet stops at read-only tracking on national carrier sites [^F0025] [^F0027] [^F0032].
- Meta Muse solved local courier handoff through its 10 November 2026 Uber Courier connector and local IPP label printing in a leaked Home Link document, yet has no dedicated return-filing skill in its leaked catalog and no Wallet refund button on completed charges [^F0003] [^F0005] [^F0006] [^F0033].
- OpenClaw solved carrier-side reliability through API-backed Atoship and Shippo skills that validate addresses, compare carrier rates, generate return labels, and track scans without touching Akamai-protected web portals, yet lacks a turnkey consumer return-portal skill or Shippo pickup tool [^F0029] [^F0030] [^F0034] [^F0038].
- OpenAI Dots and Claude Duet both lack dedicated return or courier skills in available documentation and leaked catalogs, and Claude Duet's inability to offer live browser takeover during its research preview makes authenticated merchant return portals fragile whenever CAPTCHAs, passkeys, or bot checks appear [^F0018] [^F0019] [^F0033] [^F0036].

Confidence is high on the vendor-documented architectures, approval models, and official limitations in `F0001`, `F0002`, `F0008` through `F0010`, `F0016` through `F0024`, and `F0029`. Confidence is moderate on internal step-level mechanics drawn from leaked prompt archives in `asgeirtj/system_prompts_leaks`, which are filed as unverified source claims until corroborated by live testing or cross-family review [^F0003] [^F0025] [^F0037].

## Key evidence

- Dedicated return state machine in Grok Bot: the leaked `orders-and-returns` specimen checks memory and email connectors before touching a store site, reads the store's displayed return deadline instead of computing one, asks when a return reason could shift shipping fees, gates submission behind a single confirmation widget where dismissal means refusal, attaches the QR code or downloaded label, and offers a day-before reminder routine [^F0025].
- Dual-end blocking on cloud browsers: Amazon blocked Meta Muse in September 2026 [^F0007], banned OpenAI Dots and other AI shopping agents [^F0012], and began serving Conditions-of-Use block notices to Grok Bot shoppers on 14 October 2026 [^F0028]. On the carrier side, leaked Grok Bot playbooks document Akamai Bot Manager challenges across UPS, FedEx, and USPS, noting that FedEx and USPS previously required stealth browsers on residential proxies and were never verified end to end from cloud box IPs [^F0027] [^F0031] [^F0032].
- Divergent authentication and takeover designs: all four hosted agents isolate passwords from model chat via vaults or secure login forms [^F0001] [^F0009] [^F0018] [^F0023], yet Claude Duet disables browser viewing and takeover altogether [^F0018], OpenAI Dots hands security checks to the user [^F0009], Meta Muse attempts CAPTCHAs and restricts live takeover to interactive conversation tasks [^F0004], and Grok Bot's leaked sign-in skill reads emailed one-time codes automatically from connected Gmail or Outlook mailboxes without asking [^F0026].
- Courier-booking split: Meta Muse connects to Uber Courier for local point-to-point package pickups approved in chat [^F0006]; OpenClaw pairs with Atoship and Shippo APIs for multi-carrier rates, return labels, and tracking with mandatory confirmation before live charges [^F0029] [^F0030]; Anthropic's Claude Marketplace lists an Anthropic-verified Shippo plugin installed in Claude Code with 6 installs on 1 December 2026, covering labels and tracking without pickup booking [^F0020].
- Physical and state-reconciliation hazards: Meta Muse's leaked documentation notes that files downloaded inside a cloud VM do not automatically reach the user's device [^F0041], while its Home Link integration adds IPP printing to local Brother printers [^F0005]. OpenAI Dots' leaked scheduling skill warns that editing a user's calendar does not reschedule an external appointment [^F0015], and Grok Bot's leaked FedEx playbook classifies unscanned pre-transit labels separately from lost packages [^F0042].

## Contradictions and caveats

- Leaked Grok Bot skills conflict on CAPTCHA handling: the leaked `sign-in` specimen instructs the browser subagent to attempt CAPTCHAs itself before handing off via `request_box_help` [^F0026], whereas the leaked UPS, FedEx, and USPS carrier playbooks instruct the subagent to stop immediately on any CAPTCHA without attempting to solve it [^F0027] [^F0031] [^F0032]. Both come from unverified leaked files in `asgeirtj/system_prompts_leaks` and require live testing or official clarification to settle.
- Marketing versus operational reality on Stripe Link returns: Meta's September 2026 Muse announcement highlights "no-fee returns, and a return guarantee on eligible purchases" through Stripe Link [^F0002], whereas the leaked Muse payments reference states that completed Wallet charges have no Wallet refund button and that users must file return-shipping reimbursement claims with Link themselves because Muse cannot open or settle claims [^F0003].
- Atoship Pickups API versus OpenClaw skill scope: Atoship's documentation sidebar lists `Returns` and `Pickups` API reference sections alongside its OpenClaw skill in `S0012`, yet direct fetches of the `pickups` and `returns` API reference URLs returned the generic authentication page in `S0029` and `S0030`. Whether single-parcel consumer pickup booking works through the OpenClaw skill remains unverified.
- Unverified provenance of leaked specimens: thirteen sources, `S0014` through `S0024` and `S0031` through `S0033`, come from the crowd-sourced `asgeirtj/system_prompts_leaks` GitHub repository. Per library rules, all facts drawn from specimens are labelled `source_claim` and none have yet undergone cross-family review.

## Implications

1. Build the owner's return capability around two decoupled paths: merchant-portal RMA filing with email receipt lookup, isolated credential forms, and live browser takeover or local residential-IP execution, paired with API-backed courier collection through shipping aggregators or local courier connectors to avoid scraping Akamai-protected carrier websites [^F0038] [^F0040].
2. Copy Grok Bot's pre-submission return summary pattern, bundling item, mapped reason, displayed order-page deadline, refund total, fees, and return method in one approval gate where dismissal equals refusal, alongside OpenAI Dots' optional standing approval for routine follow-up support emails after the first manual confirmation [^F0014] [^F0025] [^F0039].
3. Avoid Claude Duet's research-preview constraint of a non-interactive cloud browser without live takeover, which turns ordinary merchant 2FA and bot checks into dead ends [^F0018] [^F0039].
4. Encode three operational safeguards from the start: never retry an ambiguous submission without checking order history first, never write a confirmed pickup to the calendar until the carrier or merchant confirms it, and classify newly created unscanned labels as pre-transit instead of lost [^F0015] [^F0041] [^F0042].
5. Run one targeted technical check before building: test Atoship's Pickups endpoint and Shippo's underlying REST pickup API, or EasyPost and carrier pickup APIs for US, UK, and EU carriers, with real non-commercial accounts to establish which carriers support consumer on-demand collection booking via API.

## What was done

- Evidence lanes covered: official vendor documentation and announcements in `S0001`, `S0002`, `S0007` through `S0012`, `S0028` through `S0030`, `S0034`, and `S0035`; vendor-published and leaked skill specimens in `S0013` through `S0024` and `S0031` through `S0033`; community skill directories in `S0025`; independent reporting in `S0005`, `S0026`, `S0027`, `S0036`, and `S0037`; and Hacker News discussions in `S0003`.
- Tools and venues used: `search_web` for discovery, `hartlib.py capture` and `hartlib.py read` for storing and verifying 37 sources (`S0001`–`S0037`), GitHub REST API tree inspection for enumerating skill catalogs in `asgeirtj/system_prompts_leaks` and `goshippo/ai`, and `hartlib.py file fact` for filing 42 facts (`F0001`–`F0042`).
- Venues closed to library capture: Reddit returned a 6-character stub in `S0004`, Forbes returned HTTP 403 Forbidden on its 29 November 2026 Meta Muse Black Friday article, two guessed xAI documentation paths returned HTTP 404 before canonical URLs were resolved into `S0034` and `S0035`, and X rendered a partial public timeline behind a login wall in `S0006`.
- Suspicious sources: none of the 37 captured sources contained prompt injection targeting library researchers. All 14 prompt and skill files, `S0013` through `S0024` and `S0031` through `S0033`, were captured with `--specimen` and described solely in declarative prose without copying imperative text into facts or books.
- Books filed: Capability Study `B0001`, "Product Returns with Courier Collection Across Personal Agents", and this report. The mechanical prose check `scripts/check.mjs` was absent from the trial workspace, so both books were checked manually sentence by sentence against `hartlib-prose/references/book-prompt.md`.

## Leads not followed

- UK and European carrier pickup APIs and anti-bot behavior for DPD, Royal Mail, Evri, and DHL Parcel: time ran out after covering US carriers UPS, FedEx, and USPS; essential if the owner's agent operates in the UK or EU.
- Atoship Pickups and Returns API schema inspection via JS-rendered documentation: library capture returned the authentication landing page in `S0029` and `S0030`, leaving single-parcel consumer pickup support unconfirmed.
- Reddit user reports in `r/GrokBot`, `r/AI_Agents`, and `r/aicuriosity` plus Forbes' 29 November 2026 Meta Muse Black Friday retail test: blocked to automated library capture; may hold concrete failure stories on return portals and checkout errors.
- Claude Duet partner payment support articles, "How to use Link by Stripe with Claude Duet" and "How to use Shop Pay with Claude Duet", linked from `S0001`: could clarify whether Link return-shipping protections apply to Claude Duet purchases.
- OpenClaw `amazon-orders` and `shipment-tracker` GitHub repositories plus EasyPost and RocketShipIt pickup APIs: skipped to fit the forty-minute sitting; relevant for designing a local-first OpenClaw-style courier module.
- Additional leaked specimens in `asgeirtj/system_prompts_leaks`, including Meta Muse `docs/chat/payments-and-purchases.md` and `skills/shopping/references/browser-checkout.md`, and Grok Bot `skills/purchases.md` and `skills/site-playbooks-target.md`: could add merchant-specific detail on non-Amazon retailers.

## Reading notes

The following items were seen only in `search_web` summaries because the library could not capture the pages directly; no facts were filed from them and nothing below is quoted.

- Reddit `r/GrokBot` thread `1xh27k1`, where library copy `S0004` returned only 6 characters: search summary indicated users reporting Grok Bot being banned from Amazon and refusing to bypass anti-bot blocks.
- Reddit `r/AI_Agents` thread `1wb62zz`, not captured due to Reddit block: search summary mentioned Meta Muse's separate Sentinel architecture governing outbound activity and approvals.
- Reddit `r/aicuriosity` thread `1x8yvgj`, not captured due to Reddit block: search summary described major websites including Delta Air Lines, Amtrak, Cars.com, JPMorgan Chase, Charles Schwab, and Yelp blocking AI agents.
- Forbes article by Maureen Kerr dated 29 November 2026 on Meta Muse's Black Friday test, where library capture returned HTTP 403 Forbidden: search summary described retail friction where merchants block third-party agent checkouts or require separate logins.
- BetterClaw blog review of OpenClaw at `betterclaw.io/blog/is-openclaw-worth-it`, not captured due to time budget: search summary described small-business support testing where an unconstrained OpenClaw agent misstated a 30-day return window as 90 days until policies were hardcoded into `SOUL.md`.
