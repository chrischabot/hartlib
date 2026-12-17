# opencode

opencode has no package form for skills, commands and agents together; it reads each from its own directory. Nothing in this directory is static: the installer generates every file from the handbook and from `plugins/shared/`.

| Piece | Where | What it does |
|---|---|---|
| Skills | `~/.agents/skills/hartlib-*/` | The eleven handbook skills. opencode reads this directory beside its own. |
| MCP server | `~/.config/opencode/opencode.json` | `mcp.hartlib`, a remote server. No header by default: opencode signs in with OAuth. |
| Rule | `~/.config/opencode/hartlib/rule.md`, named in `instructions` | The stance, for sessions that involve research. |
| Commands | `~/.config/opencode/commands/hartlib-*.md` | The twelve handbook prompts: `/hartlib-research <question>`. |
| Agents | `~/.config/opencode/agents/hartlib-researcher.md`, `hartlib-reviewer.md` | Subagents (`mode: subagent`). |

If the machine already uses the older singular directories `command/` and `agent/`, the files go there. With `--project DIR` they go to `.opencode/` and the project's `opencode.json`.

## What it cannot do

- **No hook.** opencode has plugins written in JavaScript, not command hooks, and the plugin interface of opencode 2 is not the one opencode 1 has. No plugin is shipped; the rule carries the reminder, without a count of waiting notices.
- opencode cannot run a command for a header or read `keys.json`. It signs in with OAuth by default (`opencode mcp auth hartlib`). `--auth env` sends `Bearer {env:HARTLIB_KEY}` and turns OAuth off for the server. `--auth inline` writes the lane's key into `opencode.json` and sets the file to mode 600.
- opencode 1.x has no scheduler. `SCHEDULES.md` beside the rule gives cron lines for `opencode run`.
- The installer merges plain JSON only. An `opencode.jsonc` with comments is refused, with a message, and left alone.

## Check it

```
opencode mcp list           # hartlib
opencode agent list         # hartlib-researcher (subagent), hartlib-reviewer (subagent)
opencode debug skill        # the eleven hartlib-* skills, once each
```

## Verified

With opencode 1.19.6 and an isolated home: the three commands above gave those results (the MCP connection itself failed, as the server is not deployed). When Claude Code's plugin is installed too, opencode finds its copy of the skills through `~/.claude/skills` and still lists each skill once. The binary reads `{command,commands}/**/*.md` and `{agent,agents}/**/*.md`. The documentation at opencode.ai/docs, read on 1 December 2026, describes opencode 2: there servers sit under `mcp.servers` and have no `enabled` field. The installer writes the opencode 1 form, which opencode 2 also reads, and follows `mcp.servers` when the file already uses it. Not run: a live session.
