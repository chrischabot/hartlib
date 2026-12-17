# Claude Code

One plugin directory, `~/.claude/skills/hartlib/` (or `.claude/skills/hartlib/` in a project). Claude Code loads a directory there that has a `.claude-plugin/plugin.json` as the plugin `hartlib@skills-dir`, in place, with no marketplace.

| Piece | Where | What it does |
|---|---|---|
| Skills | `skills/hartlib-*/` | The eleven handbook skills, as `/hartlib:hartlib-research` and so on, loaded when relevant. |
| MCP server | `.mcp.json` | The server `hartlib` at your configured endpoint (`--url` or `HARTLIB_URL`). Its `headersHelper` runs `scripts/hartlib-headers.mjs --lane claude` at each connection. |
| Commands | `commands/*.md` | The twelve handbook prompts: `/hartlib:research <question>`, `/hartlib:review <target>`, `/hartlib:sweep <inquiry>` and the rest. |
| Agents | `agents/` | `hartlib:hartlib-researcher` and `hartlib:hartlib-reviewer`, subagents with their own context. |
| Hook | `hooks/hooks.json` | On `SessionStart` (startup, clear, compact) adds one note: the library is connected, call `brief` if this session is research, and how many notices wait. |
| Permission | `~/.claude/settings.json` | Adds `mcp__plugin_hartlib_hartlib` to `permissions.allow`, so a headless run is not refused the library's tools. `--no-allow` leaves it out. |
| Schedules | `SCHEDULES.md` | Three prompts with cron expressions, for `/schedule` or for `claude -p` from cron. |

## What it cannot do

- **`HARTLIB_KEY` does not reach the helper.** Claude Code runs a plugin's `headersHelper` without environment variables whose names look like credentials, and `KEY` is one of the patterns. The key must be in `~/.config/hartlib/keys.json`. With no key there, the helper prints `{}` and Claude Code offers OAuth under `/mcp`; `--auth oauth` installs without the helper.
- A plugin cannot ship a `CLAUDE.md` or a rule. The session-start note does that work.
- Scheduled tasks have no file to install; they are created with `/schedule`.
- The reviewer starts with no memory of the session that starts it, so a researcher uses it to review its own sitting's work before finishing, as well as for requests from other lanes.

## Check it

```
claude plugin list          # hartlib@skills-dir ... loaded
claude plugin validate ~/.claude/skills/hartlib
```
In a session, `/mcp` shows `plugin:hartlib:hartlib`, and `/hartlib:look-up <question>` runs a command.

## Verified

With Claude Code 2.1.332: `claude plugin validate` passes on the installed and the built plugin, and `claude plugin list` in an isolated config directory reports `hartlib@skills-dir`, loaded. The formats are from code.claude.com/docs (plugin manifest reference, plugin loading, hooks, MCP), read on 1 December 2026. Not run: a live session, so the hook firing and the helper being called are untested until the server is up.
