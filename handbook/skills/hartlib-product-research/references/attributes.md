# Dossier attributes

A fact that fills a dossier attribute is filed with three things beside its statement and evidence: the product, the attribute key, and a typed value. The library computes its comparison tables from these, so a fact filed as prose alone does not appear in `compare`.

In a fact's record these are the fields `subject`, `key` and `value`, beside `text`, `label`, `attribution` and `evidence`:

```json
{"text": "Parcelbot's help centre lists the Personal plan at 12 dollars a month.", "label": "verified",
 "attribution": "Parcelbot help centre", "subject": "Parcelbot", "key": "price-entry", "value": 12,
 "evidence": {"kind": "quotation", "source": "S0001", "quote": "...", "origin": "vendor pricing page"}}
```

A capability cell adds `capability` and `step`, with one of the aspect keys at the end of this page.

Every cell is in one of three states:

- **unknown**: no fact fills it. This is the default and needs no filing.
- **a value**: a fact with evidence fills it.
- **absent**: the product does not have the thing. This needs an absence, with where and when you looked.

Looking and not finding does not make a cell absent. File that as an absence with the key and the value `not-found`: the cell stays unknown, and the next researcher sees where you looked.

A set fills from several facts. Each fact adds one value with its own evidence, and the cell is the union of the facts that are served.

Types: *choice* (one value from the list), *set* (any number of values), *number*, *date*, *text* (a phrase, not a paragraph).

## General attributes, for any product

| Key | Type | Values or unit | Where it is usually found |
|---|---|---|---|
| `maker` | text | | The "about" page, launch post. |
| `unit` | choice | company, product-in-company, open-source | Decided by the researcher; see the skill. |
| `launched` | date | first public availability | Launch post, press coverage. |
| `licence` | choice | proprietary, open-source, source-available | Repository, terms. |
| `pricing-model` | choice | free, subscription, usage, one-off, mixed | The pricing page. |
| `price-entry` | number | per month, in the listed currency, with the tier named | The pricing page, with its date. |
| `free-tier` | choice | yes, trial-only, no | The pricing page. |
| `regions` | set | country or region codes | Help centre, availability notes. |
| `platforms` | set | web, ios, android, macos, windows, linux, cli | Product pages, store listings. |

## Personal-agent profile

| Key | Type | Values | Where it is usually found |
|---|---|---|---|
| `runs-on` | set | user-machine, vendor-vm, phone, server-self-hosted | Architecture and security documentation, privacy policy. |
| `own-browser` | choice | yes, uses-users, none | Documentation, demonstrations. |
| `channels` | set | app, web, voice, calls, sms, email, whatsapp, telegram, slack, teams, others by name | Product pages, help centre. |
| `model` | text | the model or models it runs on | Documentation, announcements. |
| `own-identity` | set | email, phone-number, payment-method, none | Help centre articles on email, numbers and cards. |
| `pays-with` | set | users-card, own-card, wallet, hands-off-to-user | Help centre, first-hand accounts. |
| `approval-model` | choice | asks-every-action, asks-consequential, standing-permissions, unattended | Help centre and safety pages, skill files. |
| `proactive` | set | schedules, triggers, standing-goals, none | Feature pages. |
| `memory` | choice | none, session, persistent-files, persistent-store | Documentation, privacy pages. |
| `mail-systems` | set | gmail, outlook, imap, own-mailbox, others by name | The connectors page. |
| `calendar-systems` | set | google, outlook, caldav, others by name | The connectors page. |
| `custom-mcp` | choice | yes, via-cli-bridge, reviewed-only, no | Developer documentation, connector settings. |
| `connector-source` | set | built-in, vendor-directory, user-added-mcp, third-party-gateway | Developer documentation, skill directories. |
| `skills-user-added` | choice | yes, no | Documentation. |
| `skills-published` | set | official, exported, mirrored, leaked, none | Vendor repositories, archives. |
| `blocked-by` | set | merchant or site names | News coverage, merchant statements, user reports. |

Use a listed value where one fits. Where none does, use a short new value in the same style and say so in your note on the inquiry, so that the list can grow deliberately.

## Machinery profile

One key per layer in [machinery](machinery.md). Values name the actual tool.

| Key | Type | Values |
|---|---|---|
| `mail-via` | set | `cli:<name>`, `mcp:<name>`, `connector`, `own-mailbox`, `imap`, `push-trigger` |
| `calendar-via` | set | as for mail |
| `browser-stack` | set | `cdp`, `playwright`, `own-chromium`, `accessibility-tree`, `computer-use`, `hosted:<service>` |
| `browser-tools` | set | the tool names the model calls |
| `browser-runs-on` | set | user-machine, vendor-cloud, third-party-hosted |
| `browser-takeover` | choice | watch-and-take-over, watch-only, none |
| `captcha-handling` | choice | attempts, hands-to-user, stops |
| `mcp-client` | choice | yes, via-bridge, reviewed-connectors-only, no |
| `mcp-added-by` | set | config-file, registry, in-chat, `cli:<name>` |
| `skill-format` | text | the file name and its fields |
| `skills-shipped` | number | with the date counted |
| `skills-self-written` | choice | yes, no |
| `skill-registry` | text | name and address |
| `tool-dependencies` | set | the command-line tools and services its skills call |
| `scheduler` | set | cron, heartbeat, mail-trigger, calendar-trigger, webhook, none |
| `memory-store` | text | what and where |
| `credential-store` | set | vault, `password-manager:<name>`, secure-form, none |
| `sandbox` | text | what isolates the agent, and its shell and file tool names |
| `prompt-assembly` | text | published or not, and how it is put together |

## Control and trust profile

These came out of the first six dossiers: each is a quality at least two vendors describe, and a builder would want to compare products on it.

| Key | Type | Values |
|---|---|---|
| `approval-enforced-by` | set | model, separate-classifier, harness, network-boundary |
| `non-waivable-approvals` | set | the actions that can never be put on a standing rule |
| `hard-off-limits` | set | the actions refused even with the user's approval |
| `approvals-block-work` | choice | blocks-everything, continues-independent-steps |
| `secret-visibility` | choice | never-reaches-model, blind-form-only, model-visible, mixed |
| `sign-in-codes` | choice | reads-from-mail, asks-user, refuses |
| `unattended-default` | choice | refuses-risky-actions, limited, same-as-attended |
| `unattended-purchasing` | choice | no, capped, yes |
| `background-turn-audit` | choice | shown-in-chat, audit-log-only, not-recorded |
| `agent-isolation-unit` | choice | per-agent, per-user-shared, host |
| `egress-routing` | set | vendor-datacenter, users-connection |
| `agent-identification` | choice | announces-itself, anonymous |
| `vendor-data-access` | text | what the vendor's staff and systems can read |
| `training-default` | choice | opted-in, opted-out, not-stated |
| `quota-accounting` | choice | shared-with-chat, separate, none |

## Skills and memory profile

| Key | Type | Values |
|---|---|---|
| `skill-write-gate` | choice | writes-freely, user-approves, cannot-write |
| `skill-lifecycle` | text | how a self-written skill is reviewed, archived or removed |
| `skill-marketplace-scanning` | set | static-analysis, malware-scan, model-scan, curated-review, none |
| `teach-by-demonstration` | choice | yes, no |
| `memory-consolidation` | choice | none, manual, background |
| `memory-inspectable` | choice | user-readable-files, in-app-view, no |
| `tool-surface-compression` | set | deferred-skills, tool-search, code-mode, full-schema |

## Reach profile

| Key | Type | Values |
|---|---|---|
| `outbound-telephony` | text | whether it places calls, and where |
| `meeting-attendance` | set | the meeting services it can join |
| `local-device-bridge` | set | desktop-shell, desktop-gui, mobile-device-tools, none |
| `multi-device-nodes` | choice | yes, no |
| `multiplayer-mode` | choice | single-user, team-shared, multi-tenant |
| `completion-evidence` | text | what it treats as proof that an errand is done |

## Capability cells

A capability study has a grid of steps against products. Each cell is a fact filed with the capability, the step and the product, and one of these aspects as its key: `does` (text), `uses` (set of tools and connectors), `approval` (choice: asks, acts-unasked, hands-off-to-user), `fails-by` (text), `blocked-by` (set).
