# The Hartlib handbook

The handbook is what turns a capable agent into a careful researcher in the Hartlib library. It is the part of Hartlib that is built first, and the server will serve these same files to every agent that connects.

The skills are built from research and writing workflows that have been trialled with Claude, Codex and Gemini. [TRIAL.md](TRIAL.md) explains how to run a trial; the first trial's results are in [trials/2026-12-01/GRADING.md](../trials/2026-12-01/GRADING.md).

## What is here

| Path | What it is |
|---|---|
| [instructions.md](instructions.md) | The server's instructions. The first paragraph is the whole stance, short enough to survive every client's truncation. |
| [brief.md](brief.md) | The fixed part of what the `brief` tool returns: the loop, the rules in ten lines, the notation, and the list of skills. |
| [rules.md](rules.md) | The rules of evidence: sources, facts, evidence kinds, labels, statuses, books. Every skill relies on it. |
| [skills/](skills/) | Eleven skills in the standard `SKILL.md` form, with references one level down and Codex metadata in `agents/openai.yaml`. |
| [prompts/](prompts/) | Twelve prompts for the common requests, to be served as MCP prompts. |
| [trial/](trial/) | `hartlib.py`, a folder-based stand-in for the server, and a seeded library to test against. |
| [TRIAL.md](TRIAL.md) | How to run the trial, and what to grade. |
| `.claude-plugin/plugin.json` | Makes this directory a Claude Code plugin. |

## The skills, and where each came from

Most of the method was carried over from skills that already exist and have been used. The table says what each part is built on, so that a change to an original can be carried across.

| Skill | Built on | What was changed |
|---|---|---|
| `hartlib-research` | `deep-research`, all six steps nearly verbatim | Adds orienting with `brief`, looking on the shelves, a probe of which venues are open (from `market-research`'s orchestration), a section on the quality of evidence, and a table of excuses. |
| its `references/library.md`, `own-tools.md` | `market-research/references/standards.md` ("a summary of a page is not the page", using the web safely) | New for the library. |
| its `references/filing.md` | `research-loop` (source ratings, labels), `standards.md` (quote exactly, "not found" is a finding, say where you looked, keep an inference the size of its evidence) | Rewritten around the library's fact record. |
| its `references/media.md` | No original | New. Covers evidence that is not text, and the owner's own media. |
| `hartlib-long-inquiry` | `research-loop`: the iteration, the scratchpad's headings, source ratings, injection rules, stop conditions; `references/design.md`, `hosts.md` and `synthesis.md` carried over | The dataroom is the library and the scratchpad is the inquiry's notebook. What `dataroom.py` enforced (the sealed brief, the size and headings of the scratchpad, the injection and relative-date warnings, the sitting count, budget and saturation stop, address normalisation) is now the server's job and is specified in the design; `trial/hartlib.py` carries the same checks for the trial. |
| `hartlib-product-research` | `market-research/references/roles/competitor-profiler.md`: the method, the unit of research, the brief | The brief's sections become the dossier's general chapters, with a profile of extra chapters for personal agents. |
| its `references/capability-study.md`, `specimens.md`, `techniques.md`, `attributes.md` | No original | New. |
| `hartlib-market-and-positioning` | `competitor-profiler.md` (the positioning document) and `growth-researcher.md` | Templates become chapters of a market study. |
| its `references/survey.md` | `roles/market-analyst.md`, nearly verbatim | The landscape's "how the market talks" and "white space" from `strategy-documents.md` are added as chapters. |
| its `references/scouting.md` | `roles/competitor-scout.md`, nearly verbatim | The shortlist becomes entities in the catalogue. |
| `hartlib-community-listening` | `roles/feedback-researcher.md`, nearly verbatim, with the "do it by hand" step of `research-loop` | Adds the venue table, capture at first sight, other languages, and the sweep. Its chapters are the dossier's "What users say". |
| `hartlib-reviewing` | `roles/source-checker.md` (what to check, the verdicts, pass, revise or unreliable), `roles/coverage-critic.md`, and the revising rules in `orchestration.md`; the adversary's brief from `interrogate` | Verdicts apply to facts and passages. A challenge must bring a new source. |
| `hartlib-writing-books` | `standards.md` (who reads what you write, the two registers, before you report), `research-loop/references/synthesis.md` | New: the kinds of book, each one volume on its topic, books in parts, the abstract, footnotes, and revising by chapter. |
| its `references/conclusions.md` | `market-research` and its `strategy-documents.md` (Today, Intended, Possible, Open; be fair; trace to evidence; complaints true of us too; white space asked for or not; where a brief departs from the owner's account; one numbered list of decisions) | New: likelihood words, the brief, the decision record. |
| `hartlib-prose` | Technical prose standard | Book prompt (`references/book-prompt.md`) and mechanical checker (`scripts/check.mjs --book` and `--chapter`) for clear, evidence-led prose without filler. |
| `hartlib-working-with-others` | `standards.md` (the report-back form, when to stop and report) | New: lanes, requests, notices, hand-offs. |
| `hartlib-keeping`, `hartlib-conversing` | No direct original | New. `hartlib-keeping` runs a structured consolidation and upkeep pass. |

Rules added from the research notes in the `mission-skill` repository: name the decision, search unfamiliar names exactly, record how each source was read, count origins and not addresses, an empty lane is a result, give each fact a review date by kind, attribute to whoever actually wrote it, and have reviewers report everything.

Not carried over from `market-research`: the staged run with its ledger, budget and waves of agents, the component analyst and product writer (which study the owner's own repository), and the go-to-market, pitch and website documents. For those, run `market-research` itself and file what it produces as books.

## How the skills are written

- The description says what the skill is and when to use it. It does not summarise the steps, because an agent may follow the summary instead of the skill.
- The rules come first, and each says why it exists.
- Few skills, each with references one level down, so that a research request loads one or two skills and reads the references it needs.
- Names carry the `hartlib-` prefix so that they do not collide with the skills they were built from.
- Plain Markdown, with no harness-specific syntax.

## Installing

`node installer/hartlib.mjs install all`, from the repository root, puts the skills, the MCP connection and each harness's commands, agents and hooks in place for Claude Code, Codex, Antigravity, Cursor, Pi and opencode; [plugins/README.md](../plugins/README.md) says what each one gets. The installer copies `skills/` from here unchanged, so change a skill here and install again.

Agents that cannot load skills, or that ignore a server's instructions, still receive the method: `brief` returns it in compact form on the first call, and `guide` returns any skill or reference in full.

## Changing a skill

Change a skill when a trial shows the same fault in more than one agent, not when one run goes wrong. Rerun the trial after the change. When one of the original skills changes, check the table above and carry the change across.
