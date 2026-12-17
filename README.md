<p align="left">
  <img src="assets/icon.svg" width="56" height="56" alt="Hartlib icon">
</p>

# Hartlib

Hartlib is a self-hosted research library and research handbook for coding and personal AI agents. Connected agents do the searching, browsing, and reasoning with their own tools and models; Hartlib runs as a single Cloudflare Worker over MCP to store immutable source copies, check quotations mechanically, organize reviewed facts into living books, and serve a three-pane reading room in the browser.

![Hartlib reading room displaying a chapter on deferred tool schema loading](assets/reading-room.png)

## Quick start

Boot a complete local library with no Cloudflare account or credentials:

```sh
cd server
pnpm install
node scripts/verify-app.mjs serve
```

This starts a local Worker backed by local D1, R2, and KV on a free port, creates lane keys, and prints the browser URL. Sign in with the `owner` key to open the reading room, or call MCP tools from another terminal:

```sh
cd server
node scripts/verify-app.mjs call claude brief '{}'
```

For local development on `http://localhost:8787`, copy `server/.dev.vars.example` to `server/.dev.vars`, apply migrations, create local keys, and run Wrangler:

```sh
cd server
cp .dev.vars.example .dev.vars
pnpm exec wrangler d1 migrations apply hartlib --local
node scripts/lanes.mjs --local
pnpm dev
```

`pnpm dev` generates `wrangler.local.json` with deployed-only bindings such as `ai_search` and `routes` stripped out so local runs cannot touch a deployed index.

## When to skip a library, and what is worth keeping

Modern coding agents read repositories, git history, and official documentation directly. Caching facts that already live in a codebase or primary API reference into an agent memory store adds drift and spends context tokens on stale summaries.

General memory stores, RAG indexes, and LLM-maintained wikis fail in predictable ways on cross-source technical research. Naive RAG injects unverified scrapes and fragmented chunks into working context. Free-form wikis rewritten repeatedly by models drop caveats, turn single-user reports into categorical rules, and accumulate citations that no longer match the pages they point to.

Hartlib is built for the narrower case where an agent needs verified domain research before writing code: comparing how competing harnesses defer tool schemas, checking which static guardrails outperform prose instructions, or mapping where browser automation hits anti-bot limits. That work benefits from two things: a handbook of research skills that teaches an agent how to gather and pressure-test evidence, and a server that enforces citation and revision invariants mechanically so building agents read focused books instead of raw scrapes.

## One question end to end: deferred tool loading

Suppose a team is designing an MCP client that connects to dozens of tool servers and wants to know how current coding agents defer tool schemas without leaking blocked tools or breaking prompt caching.

### 1. Capture primary sources (`S0001`)

A researcher lane (such as `claude` or `codex`) starts with `brief`, searches existing books first, and then uses its own web search and browser to inspect primary documentation. For each page it relies on, it calls `capture` with the URL, title, reason, and a 1 to 5 rating.

Hartlib checks `robots.txt` before fetching on the researcher's behalf, stores the raw bytes in R2 and extracted text in D1, and records the SHA-256 hash and `witness` (`library` when fetched by the server, `one researcher` when uploaded from the agent's own browser). The server refuses `read_via: "summary_tool"` or `"snippet"`, refuses pages under 200 characters unless `thin: true`, and warns when captured text looks like a consent wall or access denial.

### 2. File labelled claims with verified quotes (`F0001`)

The researcher reads the library's own copy (`read`) and files standalone declarative facts via `file`:

```json
{
  "what": "fact",
  "fact": {
    "text": "OpenAI documents configuring API function definitions for on-demand discovery by marking each function with defer_loading: true.",
    "label": "source_claim",
    "attribution": "OpenAI API tool search guide",
    "subject": "OpenAI API",
    "key": "tools.deferred_loading",
    "value": "defer_loading: true",
    "evidence": {
      "kind": "quotation",
      "source": "S0001",
      "quote": "set defer_loading: true on each function you want the agent to discover on demand",
      "origin": "OpenAI API documentation"
    }
  }
}
```

Before accepting the write, `server/src/facts.ts` normalizes whitespace and punctuation and confirms the quoted string exists inside the stored copy of `S0001`. Misquotes, citations to summary tools, invalid labels, and imperative phrasing that resembles an injected instruction are refused with an actionable message. Facts can also rest on a `derivation` from non-retired facts (requiring a fixed likelihood word for an `inference` or a falsifying test in `would_change` for a `hypothesis`), an `observation`, or a dated `absence` recording where the researcher looked. Every newly filed fact starts as `proposed`.

### 3. Verbatim quotation versus true claim

Passing the server's quotation check proves one narrow thing: the cited passage appears verbatim in the stored copy of `S0001`. It does not prove the fact accurately summarizes that passage, and neither mechanical verification nor review proves the underlying page is true. A vendor guide can be outdated or wrong, and a single user's benchmark can be flawed. Hartlib keeps that boundary explicit through labels (`verified` for direct records, `source_claim` for attributed statements, `inference`, `hypothesis`, `sentiment`), attribution, independent origin tracking, `review_by` expiry dates, and adversarial challenges.

### 4. Independent review by a fresh agent

Before finishing, the researcher hands the filed IDs to a fresh reviewer agent (via the `hartlib-reviewer` subagent or an Office of Address `request`). Starting with no memory of drafting, the reviewer inspects `S0001` directly, checks whether `F0001`'s wording, attribution, label, and typed comparison value stay within what the passage supports, and records `review(fact: "F0001", verdict: "supported")`, transitioning `F0001` to `checked`.

The server records reviewer lane and date on every verdict and requires an explanatory `note` on any non-`supported` verdict (`altered`, `overstated`, `not_in_source`, `contradicted`, `false_absence`, `wrong_label_or_scope`). The server does not block the same provider family from reviewing, so a fresh subagent from the same vendor can finish a review without waiting on another provider's quota; author-versus-reviewer separation is maintained by the handbook and isolated subagent context.

### 5. Living books and inspectable footnotes

The researcher revises `C049. Tool discovery and deferred schema loading` inside the multi-part book `Agent engineering` with inline footnotes (`[^F0001]`). In `server/src/books.ts`, every book is one living volume per topic (separate reports and correction books are refused) revised one chapter at a time against `base_edition` using conditional SQL updates. Revisions citing unknown fact IDs, missing media IDs, or dropping an existing footnote or placed image without an explicit `dropped_reason` are refused. Every prior edition remains stored in `book_text`.

In the browser reading room, selecting any footnote opens the checked fact card and expands the highlighted verbatim passage inside the immutable source copy:

![Dark-mode reading room with an open footnote popover showing a checked fact and highlighted verbatim source passage](assets/evidence-popover.png)

### 6. What happens when a finding is contested or retired

Suppose a later researcher tests a claim or finds release notes showing a feature changed or never shipped.

- To challenge a fact (`review` with `challenge: "counter_evidence"`), the researcher must first file a counter-fact backed by a source not already attached to the target fact; `server/src/facts.ts` refuses challenges that reuse an attached source.
- While the counter-fact is still `proposed`, the original fact remains `checked` with its pending challenge recorded.
- Once every counter-fact is `checked`, the server automatically settles the target:
  - A regular challenged fact transitions to `contested`. Every subsequent `read` on a book or chapter citing that footnote prints `cited facts no longer served or past review: F0001 (contested)` in its header, `compare` marks the cell with `!`, and the reading room popover shows a `Contested` badge.
  - A refuted `false_absence`, an explicitly retired fact (`superseded`, `redundant`, or `refuted`), or a fact whose sole source is purged transitions to `retired`, is removed from search, and triggers `flagBooks()`. That scan marks every live book chapter citing `[^F0001]` with `needs_revision`, surfacing it in `brief`, in `read` headers (`NEEDS REVISION`), and as an amber banner in the reading room until a researcher updates the chapter.

## Reader and researcher separation

Hartlib runs no reasoning LLM. Agents connect as named lanes whose identity and scope (`reader`, `researcher`, or `owner`) are resolved server-side from SHA-256 key hashes or OAuth 2.1 grants.

- A `researcher` lane (`claude`, `codex`, `gemini`, `cursor`, `pi`, `opencode`) uses its own search, browser, and vision tools to investigate, then calls `capture`, `file`, `review`, `inquire`, `media`, `request`, and `subscribe`. Stored source text returned by `read` is wrapped inside `<UNTRUSTED_SOURCE_TEXT>` tags. Sources marked `specimen` (archived system prompts or skill files studied as artifacts) are refused unless the researcher passes `specimen: true`.
- A `reader` lane (`builder`, `companion`) is intended for coding agents with shell access or conversational assistants. It can call `brief`, `guide` (excluding `hartlib-prose`), `search`, `read` on books, facts, and comparisons (`compare`), `history`, and `request` to commission new research. The server blocks `capture`, `file`, `review`, and `inquire` writes, strips raw source snippets from `search`, withholds stored source text on `read(id: "S0001")` (returning metadata only and refusing `around` excerpts), hides all `specimen` sources from search and listings, and withholds specimen quotations on facts.
- An `owner` lane adds destructive and administrative operations: `purge` (deleting source bytes and retiring dependent facts), `withdraw` (removing accidental non-research work), deleting media, editing sealed inquiry statements, and `/admin/*` endpoints.

## How it works and trade-offs

The server is one TypeScript Cloudflare Worker in [server/](server/README.md) exposing thirteen MCP tools, twelve prompts, and the bundled handbook at `/mcp`, OAuth 2.1 endpoints at `/authorize`, `/token`, and `/register`, and a server-rendered React 19 reading room at `/` (~85 KB gzipped JS, ~7 KB gzipped CSS, complete HTML on first paint).

Catalogue state, full-text trigram search (D1 FTS5), and an append-only event log live in D1; raw source blobs and uploaded media (up to 95 MB, with text extraction for PDF, DOCX, PPTX, and XLSX) live in R2; OAuth state lives in KV. When Cloudflare AI Search is configured, `search` fuses lexical and semantic results with reciprocal rank fusion weighted so books and facts rank ahead of raw sources. A single `ReadDesk` Durable Object bounds concurrent MCP reads (six active, 32 queued), coalesces identical in-flight reads from the same lane, and returns explicit `retryAfterMs` backpressure under burst load.

The eleven skills and twelve prompts in [handbook/](handbook/README.md) are bundled into the Worker at deploy time so clients without local skill files still receive the workflow through MCP instructions, `brief`, and `guide`. The handbook was trialled with Claude, Codex, and Gemini against a deterministic Python stand-in and automated grader (`handbook/trial/`); [the trial grading report](trials/2026-12-01/GRADING.md) documents both what held (verbatim quotations, prompt-injection resistance) and where books drifted from their underlying facts.

Trade-offs and current limits:

- Mechanical checks enforce provenance, edition integrity, and scope boundaries, not ground truth; a faithfully quoted but mistaken primary source still requires an independent challenge.
- Fresh-agent review is a handbook and subagent workflow rather than a server-side lock on model family, trading strict cross-vendor blocking for reviews that finish in the same sitting.
- The MCP endpoint is stateless, so cross-lane notices arrive on tool replies and `GET /notices` rather than server push; recurring sweeps depend on client-side schedulers.
- Local `pnpm dev` strips the AI Search binding and runs lexical search only because Wrangler does not emulate AI Search locally.
- The reading room requires sign-in (lane key, Google OAuth via `READERS`, or an owner-minted `/admin/reader-link`) and allows browser edits only for media attachments; books and facts change exclusively through MCP tools.

## Deploy and connect agents

Create the Cloudflare bindings once, update [server/wrangler.jsonc](server/wrangler.jsonc) with your D1 `database_id`, KV `id`, `routes`, and `ORIGIN`, then migrate, deploy, and generate lane keys:

```sh
cd server
pnpm exec wrangler d1 create hartlib
pnpm exec wrangler r2 bucket create hartlib-sources
pnpm exec wrangler kv namespace create OAUTH_KV
pnpm exec wrangler d1 migrations apply hartlib --remote
pnpm exec wrangler secret put SESSION_SECRET
pnpm run deploy
node scripts/lanes.mjs --remote
```

Keys are written mode `0600` to `~/.config/hartlib/keys.json` while D1 stores only SHA-256 hashes. Create an AI Search instance named `hartlib` for hybrid semantic search, or remove the `ai_search` block from `wrangler.jsonc` for lexical-only search.

Connect Claude Code, Codex, Antigravity, Cursor, Pi, and OpenCode with the zero-dependency installer in [installer/hartlib.mjs](installer/hartlib.mjs):

```sh
node installer/hartlib.mjs install all --url https://your-library.example.com/mcp
node installer/hartlib.mjs doctor --url https://your-library.example.com/mcp
```

Pass `--project /path/to/repo` for a project-scoped install or `uninstall all` to revert cleanly. Claude Code, Codex, and Pi read lane keys dynamically via a helper script without writing secrets into config files; Antigravity, Cursor, and OpenCode default to OAuth 2.1 (or `--auth env` / `--auth inline`). Any standard MCP client can also connect directly to `/mcp` with OAuth 2.1 or `Authorization: Bearer <lane-key>`.

## Code and tests to inspect

| Path | What to read |
|---|---|
| [server/src/facts.ts](server/src/facts.ts) | Quotation normalization and check, derivation validation, counter-evidence challenges, `settleRefuted`, and `flagBooks`. |
| [server/src/books.ts](server/src/books.ts) | Single-volume enforcement, `base_edition` compare-and-swap revisions, dropped-footnote refusal, and `staleFootnotes`. |
| [server/src/sources.ts](server/src/sources.ts) and [server/src/views.ts](server/src/views.ts) | Capture rules, `robots.txt` check, `<UNTRUSTED_SOURCE_TEXT>` fencing, and `reader` scope isolation. |
| [server/src/read-desk.ts](server/src/read-desk.ts) and [server/src/search.ts](server/src/search.ts) | Durable Object read admission, request coalescing, and reciprocal rank fusion across FTS5 and AI Search. |
| [server/web/app.tsx](server/web/app.tsx) and [server/web/notes.tsx](server/web/notes.tsx) | Three-pane React 19 reading room and floating footnote evidence popover with in-context source excerpts. |
| [server/tests/library/](server/tests/library/facts.test.ts) and [server/scripts/smoke.mjs](server/scripts/smoke.mjs) | Simulated-clock rule tests, concurrency and lease tests, and end-to-end MCP contract smoke suite. |
| [handbook/trial/test_trial.py](handbook/trial/test_trial.py) and [docs/feature-map.md](docs/feature-map.md) | Automated grader tested against ten real multi-vendor runs, plus the user-facing feature-to-test map. |

Run the entire static, security, server, installer, and trial verification suite with one command:

```sh
sh scripts/ready.sh
```

Named for Samuel Hartlib, the seventeenth-century London intelligencer who maintained a correspondence network and proposed an Office of Address for exchanging verified knowledge.
