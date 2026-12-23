# The Hartlib server

One Cloudflare Worker serving the MCP endpoint and the reading room. It stores, checks and serves; it does no research and runs no model. The agents that connect are the researchers.

| Address | What it is |
|---|---|
| `/mcp` | The MCP endpoint: thirteen tools, twelve prompts, the handbook as resources. |
| `/` | The reading room: the books by shelf, their chapters, the evidence behind each footnote, and the media, behind a sign-in. Only media can be changed there. |
| `/authorize`, `/token`, `/register` | OAuth 2.1 for clients that cannot send a header. The consent page asks which lane the client speaks as. |
| `/notices` | How many requests arrived for a lane since it last read its brief. Session-start hooks call it. |
| `/upload/<token>`, `/blob/<id>` | A page or image handed over by `capture`, and a stored image for a reviewer to compare with its description. |
| `/media`, `/media/M0001/{file,small,large}`, `/upload/<token>/<name>` | Files coming in with `PUT`, and going out whole, in ranges, or as a smaller picture. |
| `/admin/*` | The owner's upkeep: import, self-check, semantic reindex, a manual run of the scheduled work (subscriptions, and putting earlier editions away). |

## Lanes and keys

A caller is a lane: a name, a model family and a scope (reader, researcher or owner). The family records which model wrote or reviewed a thing, and the server takes it from the lane, never from what the caller says. A review may come from any family: what counts is that a fresh agent made it. A reader is given books, facts and comparisons, never the stored text of sources, and may ask for research with `request`.

Keys are made by `node scripts/lanes.mjs --remote` and written to `~/.config/hartlib/keys.json` (mode 600); the database holds only their hashes. Send one as `Authorization: Bearer <key>`, or sign in with OAuth and give the key on the consent page (the owner, signed in to the reading room, chooses a lane from a list instead).

```
node scripts/lanes.mjs --remote                        # create the default lanes that do not exist yet
node scripts/lanes.mjs --remote pi:openai:researcher   # create or change one lane: name:family:scope
node scripts/lanes.mjs --remote --rotate codex         # a new key for a lane
node scripts/lanes.mjs --remote --wake codex=https://… # where the dispatcher posts when a request arrives for it
```

Cursor, Pi and opencode can run any model, so each starts as its own family. Set the family to the model actually used there (the second line above), so that the record of who wrote and reviewed is true.

## The reading room

A three-pane reader in the manner of a mail client: shelves on the left, the chapters of the open book (or the latest revisions, or search results) in the middle, and the chapter on the right. On a phone the panes become a navigation stack. The Worker renders each page with React and inlines its data, and the browser script in `web/` only takes over the finished HTML, so the first paint needs no script. `node scripts/build-web.mjs` (run by `pnpm bundle`) bundles `web/` into `public/` and writes `src/reader/assets.gen.ts`; both are generated and not committed.

Sign-in sets a signed cookie that lasts a year. There are three ways in:

- **Google**, for the addresses in the `READERS` variable (`email:lane`, comma-separated). It stays dormant until the secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; the OAuth client needs the redirect address `https://<your-domain>/auth/google/callback`.
- **A sign-in link**: `POST /admin/reader-link` with the owner's key and `{"email": "…", "days": 90}` returns `/auth/link/<token>`, usable on several devices until it expires. KV keeps only the token's hash.
- **A lane key** on the sign-in page, while Google is not configured.

Each reader's read and unread chapters are kept in the `marks` table. On a reader's first visit everything already on the shelves counts as read, so only later revisions show as new.

## Media

The owner's own pictures, documents, slides, workbooks and recordings, kept beside the books. Any type is taken, up to 95 MB a file. There are three ways in:

- **The reading room.** Drop or paste files or whole folders anywhere. On an open chapter they are attached to it; in the media list they join the collection in view. The folders a file was in become its tags.
- **An agent**, with the `media` tool, which opens an address for `curl -T`. What is known of one file goes after its name: `oven.png?title=…&describe=…&tags=oven,dawn`. Each reply carries the SHA-256 of what arrived.
- **A terminal**: `node scripts/upload-media.mjs ~/notes/diagrams --collection Architecture` sends a folder to the deployed library, and `--dry-run` lists what it would send. `--book B0001 --chapter "Context assembly"` attaches what is sent. `--manifest files.json` sends a list with each file's title, description, tags and page, and `--out ids.json` writes the ids and lets the next run send only what changed.

The library reads the text of PDF, Word, PowerPoint, Excel, Markdown, HTML and plain files of up to 20 MB, so that search finds them by it. It reads no text out of a scan or a picture, keeps the first two million characters of a longer text, and shows a date in a workbook as Excel's number for the day. Smaller copies of a picture are made by Cloudflare Images when first asked for and then kept in R2, so each picture uses at most two of the account's monthly transformations; past the allowance, the original is shown.

Files may be sent many at a time. A library that cannot keep up answers 503 and says to send the file again, which the reading room, the script and the `curl` line an agent is given all do by themselves. Sending a file again never doubles it, and completes whatever a fault left undone. `node scripts/reindex.mjs --kinds media` does the same for every item at once, and `--kinds fact` and `--kinds book` put back what search lacks of those. `--kinds gone` takes retired facts and folded books out of the index by meaning, should any be left there, and `--kinds source` takes out sources, which a library from before 23 December 2026 still has in it.

A file is always served so that it cannot run: markup as plain text, a drawing inside a sandbox, and a type the browser has no safe viewer for as a download.

## Where things live

- **D1 `hartlib`**: the catalogue. Sources and their text, facts with evidence and verdicts, books and every edition, inquiries and notebooks, media and where each item is attached, requests, notes, subscriptions, an append-only event log, and two trigram full-text indexes (so Chinese is searchable): one of what the library wrote, and one of the stored pages, which holds no second copy of them.
- **R2 `hartlib-sources`**: the bytes of each captured page and image, and of media under `media/`.
- **AI Search `hartlib`**: search by meaning in books, facts and media, merged with the full-text results. Sources are found by their words alone, because indexing whole pages cost the most and crowded out the rest. It is a view of the catalogue and can be rebuilt from it.
- **KV `hartlib-oauth`**: OAuth clients, grants and tokens.
- **Cron, every six hours**: copies due subscriptions and stores a new source when a page changed, and puts away earlier editions that are still stored whole.
- **Cloudflare Bot / Browser Integrity Check** (optional zone rule, not in `wrangler.jsonc`): if you connect an MCP client whose HTTP user-agent triggers Cloudflare's Browser Integrity Check (such as `Python-urllib`), add a zone configuration rule disabling Browser Integrity Check for your Hartlib hostname. The Worker authenticates every request with a lane key or OAuth token.

The handbook is bundled into the Worker at deploy time from `../handbook`, so `brief` and `guide` serve the version in the repository.

## Working on it

```
pnpm install
pnpm check                              # bundle the handbook and type-check
pnpm exec wrangler d1 migrations apply hartlib --local
node scripts/lanes.mjs --local          # local lanes; keys in .dev.keys.json
pnpm dev                                # http://localhost:8787 (copy .dev.vars.example to .dev.vars first)
pnpm smoke                              # integration checks over MCP, against an empty library it boots and removes
pnpm test                               # every test; see below for the kinds
pnpm ready                              # every check: before a commit or a deploy
pnpm run release                            # put the commit live: every check, migrations, the Worker, then the two below
pnpm check:live && pnpm check:library   # what only the deployed library can answer; neither changes a record
```

`wrangler.jsonc` holds placeholders for the ids and the address of your own deployment. Copy it to `wrangler.private.jsonc`, which Git ignores, and put yours there. `pnpm run release` and the scripts that speak to a deployed library use it (`HARTLIB_ORIGIN` or `--origin` names another). A release needs a clean commit. It notes a point in the database to go back to, applies new migrations, deploys straight after them, and prints how to undo each if something is wrong.

`pnpm dev` runs from `wrangler.local.json`, written each time from `wrangler.jsonc` without the AI Search binding. Wrangler has no local form of that index, so with the binding a local run would write its test records into the deployed library's. Local search is therefore by words only.

The tests and `pnpm smoke` need no setup: `scripts/local-server.mjs` gives them a database, keys and a port of their own, and no Cloudflare credentials. `node scripts/verify-app.mjs serve` boots the same thing to try by hand; [the feature map](../docs/feature-map.md) says what to try.

| Tests | What runs | For |
|---|---|---|
| `tests/property`, `golden`, `contract` | Pure functions and files | Text handling, rendering, addresses, the handbook's references |
| `tests/library` | The Worker's modules in Node, on a real local D1, R2 and KV, with the clock, the network and the index by meaning under the test's control | Rules, races, anything that takes days |
| `tests/browser` | The React app in a simulated page | Clicks, keys, gestures |
| `tests/integration` | The whole Worker in Wrangler | HTTP, MCP, sign-in, the owner's scripts |

`pnpm check:live` asks the deployed library what no local test can: that search by meaning works and answers in good time, that a chapter arrives within half a second at the median, and, once Google sign-in is set up, that Google accepts it. `pnpm check:library` verifies that every quotation is in its stored copy, every checked fact has a supporting verdict, every footnote resolves, every earlier edition can be put together, and search can find every record. It notes which quotations it found, and passes over them next time unless their evidence changed; add `--full` to look at every one again.

Dependencies are pinned a little behind the newest releases because a release must be eight days old to be resolved (`minimumReleaseAge` in `pnpm-workspace.yaml`); `@cloudflare/workers-oauth-provider` is at 1.3.0 for that reason.

## Bringing a folder library in

`node scripts/import-library.mjs` reads `../library` (written with `handbook/trial/hartlib.py`) and replaces each record by id, so it can be run again. `node scripts/reindex.mjs` then rebuilds the semantic index. Media filed in a folder library are not brought in; send the files with `upload-media.mjs`.

## What is not built

- Notices reach an agent on its next tool reply and at session start, not as a push. The MCP endpoint is stateless, so there are no server-sent events between calls. A listening stream must not be told that the tools changed when it opens: a client answers by connecting again, and one did so 47,000 times in about half an hour on 18 December 2026. `brief` names every tool instead.
- The dispatcher posts a small JSON message to a lane's wake address; no lane has one set yet.
- Mail-in and bookmark subscriptions from the design. Subscriptions are web addresses only.

## Research reads and review replay

The named ReadDesk Durable Object admits six concurrent catalogue reads, coalesces identical in-flight requests from the same lane and queues another 32. Excess requests receive a retry delay. The guard covers the MCP read operation; authentication, search and other tools have their own paths. Clients can read 25 facts in one call or request a chapter with eight cited facts at a time. Each page preserves the edition and exposes full fact evidence subject to the caller's source permissions. Review notes remain available with `review_notes:true`.

Successful reads expose `queueMs` and `serviceMs` in MCP result metadata. These measure the shared read operation inside the Worker. Calls joined to the same in-flight operation receive the same timings. Client-side elapsed time also includes authentication and network transit.

To replay the frozen Memory, Connectors and Files chapter workloads, run `node scripts/review-pilot.mjs packet`. The read-only script uses the configured research lane and prints call counts, wall time, returned bytes and a digest of the chapter and fact statements. Compare with `legacy` recorded on the original release. Timing includes network latency.

For a dated change to a comparison, file the new fact under the same subject and attribute, with its scoped value, `valid_from` and `replaces_comparison` naming the earlier fact. When the successor is checked it takes effect for the specified dates. Both records remain readable and the prior effective date can be selected with `as_of`.
