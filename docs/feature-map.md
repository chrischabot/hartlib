# Feature map

What someone can do with Hartlib, how they reach it, and what shows that it works. "Smoke" is `server/scripts/smoke.mjs`; the other tests named are under `server/tests/`. All of them run in `sh scripts/ready.sh` unless the last column says otherwise.

## Trying it by hand

```
cd server
node scripts/verify-app.mjs serve                        # an empty library on a free port, until Ctrl-C
node scripts/verify-app.mjs call claude brief            # in another terminal: a tool, as a lane
node scripts/verify-app.mjs get / --out /tmp/page.html   # a page, signed in as the owner
```

`serve` prints the address and where the lane keys are. To look at the reading room in a browser, open the address and sign in with the owner's key. The library starts empty: file a source, a fact and a book with `call` first.

## For an agent, over MCP at `/mcp`

| ID | What it does | Reached by | What proves it |
|---|---|---|---|
| `mcp.identify` | Speaks as a lane, with that lane's scope | `Authorization: Bearer <lane key>` | Smoke: no key is 401; a reader is refused what researchers may do |
| `mcp.oauth` | Signs in without a header | `/authorize`, `/token`, `/register` | `integration/sign-in.test.ts`: by key, by the owner's choice, renewed, refused |
| `mcp.orient` | Learns the library's state and method | `brief`, `guide`, prompts, resources | Smoke; `contract/repository.test.ts` for every text the handbook names |
| `mcp.capture` | Keeps a copy of a page or an image | `capture`: an address, text or an upload | `library/sources.test.ts`: robots.txt, refusals, images, a site that never answers or never stops; `integration/library.test.ts` for uploads and HTML |
| `mcp.file` | Files facts, books, chapters and notes | `file` | Smoke; `library/facts.test.ts` for each kind of evidence; `library/books.test.ts` for editions, and two at once; `library/cost.test.ts` for how an earlier edition is kept |
| `mcp.media` | Adds the owner's files, looks at them, describes them, puts them on pages | `media`, `read M0001`, `read list:"media"`, `![caption](M0001)` in a chapter | Smoke; `library/media.test.ts` for the rules, describing many at once and sending a file again; `integration/media.test.ts` for sending with curl, what is said of each file, its checksum, and links; `property/documents.test.ts` for the text of PDF and Office files |
| `mcp.review` | Judges, challenges and retires | `review` | Smoke; `library/facts.test.ts` for disputes; `library/books.test.ts` for `fold`, parts and `withdraw`; `library/sources.test.ts` for `purge` |
| `mcp.find` | Searches, reads, compares, looks back | `search`, `read`, `compare`, `history` | Smoke covers a named chapter and a long source read page by page. `library/search.test.ts` checks title and part matches, repeated passages, chapter grouping, search by meaning, sources found by words alone, and numbers such as "chapter 35". `library/cost.test.ts` checks database trips and scans. `pnpm check:live` tests the deployed index by meaning. |
| `mcp.collaborate` | Asks others for work and takes it | `request`, notices on replies | `library/desk.test.ts`: random sequences against a model of the lease, wake addresses, notices |
| `mcp.inquire` | Keeps a question and its notebook | `inquire` | `library/desk.test.ts`: statement, sittings, what a notebook must have |
| `mcp.subscribe` | Has the library watch a page | `subscribe`, cron | `library/sources.test.ts`: baseline, changes, misses, pausing, and more of them than one pass takes, over simulated days |
| `mcp.contract` | Finds the same tools and arguments as before, and is not sent round in circles by a listening stream | `tools/list`, `subscriptions/listen` | `integration/library.test.ts` against `golden/__snapshots__/tools.json`; `contract/repository.test.ts` for the list in `brief` |

## For a reader, in a browser

| ID | What it does | Reached by | What proves it |
|---|---|---|---|
| `room.sign-in` | Signs in and lands where they were going | `/signin` with a lane key | `integration/reading-room.test.ts`: wrong key, forged session, no other site |
| `room.google` | Signs in with Google, or with a link | `/auth/google`, `/auth/link/<token>` | `library/google.test.ts`, with Google's answers played by the test; `integration/sign-in.test.ts` for links. `pnpm check:live` asks Google itself, once its secrets are set on the deployment |
| `room.read` | Reads a chapter with its notes, and follows its links without leaving the page. The words of a chapter arrive as it is opened, and those of the next while it is read | `/b/B0001/<chapter>` | `integration/reading-room.test.ts`; `golden/chapter.test.ts`; `property/markdown.test.ts`; `browser/app.test.tsx` for links |
| `room.evidence` | Opens the evidence behind a footnote | A note's number | `browser/app.test.tsx`; `integration/reading-room.test.ts` for the passage in its source |
| `room.unread` | Sees what changed since last time | Latest, dots in the lists | `integration/reading-room.test.ts`; `browser/app.test.tsx` |
| `room.search` | Finds a book | `/search?q=` | `integration/reading-room.test.ts`; `browser/app.test.tsx` |
| `room.media` | Browses, searches, narrows and orders media, opens one; a data file is a table | `/media`, `/media?in=…&tag=…&by=title`, `/media/M0001`, and beside a search | `browser/app.test.tsx`; `integration/media.test.ts`; `property/addresses.test.ts` |
| `room.add` | Adds files, describes them, attaches them to a chapter | Drop or paste anywhere, Add files, the paperclip on a chapter | `browser/app.test.tsx`; `integration/media.test.ts`, with what a reader lane and another site may not do |
| `room.pictures` | Sees pictures in and under a chapter, opens them large, draws nearer, and swipes to the next | A chapter that has some, or an open item | `golden/chapter.test.ts`; `property/markdown.test.ts`; `browser/app.test.tsx` |
| `room.move` | Moves between panes, swipes back | Arrows, gestures, a phone | `browser/swipe.test.tsx`; `browser/app.test.tsx` for keys; `property/addresses.test.ts`. How it looks and feels is for a person |

## For the owner, at a terminal

| ID | What it does | Reached by | What proves it |
|---|---|---|---|
| `owner.install` | Connects six harnesses, and later brings them up to date without changing how each connects | `node installer/hartlib.mjs install all` | `installer/test.mjs` |
| `owner.release` | Puts a commit live in the safe order, with a way back | `pnpm run release` | Each step has its own test; the order is proven by releasing |
| `owner.lanes` | Makes and rotates keys | `node scripts/lanes.mjs` | `integration/owner.test.ts`: create, rotate, wake |
| `owner.audit` | Checks the catalogue against itself | `pnpm check:library`, `--full` for every quotation again | `library/cost.test.ts`; `integration/library.test.ts` locally. Run it after a deploy |
| `owner.live` | Checks that the deployed library answers, searches by meaning and is quick | `pnpm check:live` | `integration/owner.test.ts` locally. Run it after a deploy |
| `owner.import` | Brings a folder library in | `node scripts/import-library.mjs` | `integration/owner.test.ts`, twice over |
| `owner.media` | Sends whole folders of files, or a list with what is known of each | `node scripts/upload-media.mjs`, `--manifest` | `integration/media.test.ts`, twice over |
| `owner.trial` | Tries the handbook on agents and grades the result | `python3 handbook/trial/hartlib.py`, `grade.py` | `handbook/trial/test_trial.py`, against the ten real runs |
