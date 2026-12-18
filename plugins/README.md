# Hartlib in six harnesses

Each directory here holds what one agent harness needs to be a researcher in the Hartlib library: the MCP connection, the handbook skills, and whatever else that harness can load. The installer in `installer/` puts them in place.

```
node installer/hartlib.mjs install all --url https://hartlib.example.com/mcp
```

That installs into the home directory. `install <harness>` does one, `--project DIR` installs into a project instead, `--dry-run` prints what would change, `uninstall` takes it all back, and `doctor` reports what is installed, whether each lane has a key and whether the server answers. Files that hold other things (your `settings.json`, `config.toml`, `mcp.json`) are merged into, never replaced, and copied to `<name>.hartlib-bak-<time>` before they change.

Run `install all` again whenever the handbook changes. It keeps the address, lane, way to authenticate and `--no-allow` each harness was installed with, unless you name another (`--auth auto` returns to the default). A Hartlib section of `AGENTS.md` that you have rewritten, and skills of your own inside a plugin directory, stay as they are, and the report says so.

## What each harness gets

| | Claude Code | Codex | Antigravity | Cursor | Pi | opencode |
|---|---|---|---|---|---|---|
| Skills (11) | in the plugin | `~/.agents/skills` | in the plugin | `~/.agents/skills` | `~/.agents/skills` | `~/.agents/skills` |
| MCP server | plugin `.mcp.json` | `config.toml` | plugin `mcp_config.json` | `~/.cursor/mcp.json` | `mcp.json` | `opencode.json` |
| Commands (12) | `/hartlib:research` | `/prompts:hartlib-research` | none; skills run as `/hartlib-research` | `/hartlib-research` | `/hartlib-research` | `/hartlib-research` |
| Agents (researcher, reviewer) | yes | yes | yes | yes | no | yes |
| Session-start hook | yes | yes, once trusted | yes | yes | an extension | no |
| Rule | no; the hook carries it | block in `AGENTS.md` | `rules/AGENTS.md` | `rules/hartlib.mdc` | no; the extension carries it | `instructions` entry |
| Schedules | prompts for `/schedule` | prompts for the app | three automations, off | prompts for the dashboard | cron lines | cron lines |
| Key from `keys.json` | read at connect | read at connect | `--auth inline` | `--auth inline` | read at connect | `--auth inline` |
| Key from `HARTLIB_KEY` | no | yes | no | `--auth env` | yes | `--auth env` |
| OAuth | `--auth oauth` | `--auth oauth` | default | default | default without a key | default |
| Library tools pre-approved | `settings.json` | `config.toml` | `antigravity-cli/settings.json` | `cli-config.json` | not needed | not needed |

Each directory's README says where every piece goes, what the harness cannot do, and what was checked against its documentation and its installed binary on 1 December 2026.

## Lanes and keys

A lane is one harness running one model family, and each has its own key. The default lanes are `claude`, `codex`, `gemini` (Antigravity), `cursor`, `pi` and `opencode`; `--lane NAME` installs one harness under another name.

Keys live in `~/.config/hartlib/keys.json` (mode 600), a map from lane to key, or in `HARTLIB_KEY`, which wins when set. Three harnesses can run a command when they connect, so they read the key at that moment and no secret is written into their config: Claude Code, Codex and Pi. The other three cannot read a JSON file. By default they sign in with OAuth, once per harness. `--auth inline` writes the lane's key into their config instead (home directory only, file mode 600), and `--auth env` makes Cursor and opencode send whatever `HARTLIB_KEY` holds when they start.

## One source for the skills

Nothing here is a copy of the handbook. The installer reads `handbook/skills/` and copies the skill directories unchanged, turns `handbook/prompts/` into each harness's command format, and quotes the first paragraph of `handbook/instructions.md` in the rule. Change the handbook and run `install` again.

Four harnesses read `~/.agents/skills`, so they share one copy there; `uninstall` removes it with the last of them.

## What is in `shared/`

| File | Used for |
|---|---|
| `scripts/hartlib-headers.mjs` | Prints the `Authorization` header for a lane. Claude Code, Codex and Pi run it when they connect. |
| `scripts/hartlib-hook.mjs` | The session-start hook: one note saying the library is connected, and how many notices wait for the lane. |
| `scripts/hartlib-lib.mjs` | Key lookup and the note's text, shared by the two above and by Pi's extension. |
| `agents/` | The researcher and the reviewer, written once and given each harness's frontmatter by the installer. |
| `rule.md` | The always-on rule, around the stance quoted from the handbook. |
| `schedules.json` | Three unattended jobs: take requests hourly, run sweeps daily, keep the library weekly. |

The count of waiting notices comes from `GET /notices` on the server, which answers a lane key with the requests open for that lane and does not mark the lane as present. If the server cannot be reached the hook prints the note without a count.

## Other commands

`node installer/hartlib.mjs build all --out DIR` writes each package whole, with the skills inside, plus the marketplace files that `claude plugin marketplace add DIR` and `codex plugin marketplace add DIR` read. Use it to try a package with `claude --plugin-dir`, `cursor-agent --plugin-dir` or `agy plugin install`, not in addition to `install`.

`node installer/test.mjs` runs the tests in a temporary directory with its own home. `HARTLIB_TEST_BINARIES=1` also validates the built packages with `claude`, `agy` and `codex` if they are on `PATH`.
