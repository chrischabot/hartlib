# Cursor (editor and `cursor-agent`)

A local plugin in `~/.cursor/plugins/local/hartlib/`, the MCP entry in `~/.cursor/mcp.json`, and the skills in `~/.agents/skills/`. The editor and `cursor-agent` read all three.

| Piece | Where | What it does |
|---|---|---|
| Skills | `~/.agents/skills/hartlib-*/` | The eleven handbook skills. |
| MCP server | `~/.cursor/mcp.json` | `mcpServers.hartlib` with the URL. No header by default: Cursor signs in with OAuth. |
| Rule | plugin `rules/hartlib.mdc` | `alwaysApply: true`: the stance, for sessions that involve research. |
| Commands | plugin `commands/hartlib-*.md` | The twelve handbook prompts, such as `/hartlib-research`. |
| Agents | plugin `agents/` | `hartlib-researcher` and `hartlib-reviewer` subagents. |
| Hook | plugin `hooks/hooks.json` | On `sessionStart` returns `additional_context`: the library is connected, and how many notices wait. |
| Permission | `~/.cursor/cli-config.json` | Adds `Mcp(hartlib:*)` to `permissions.allow` for `cursor-agent`. `--no-allow` leaves it out. |

With `--project DIR` there is no plugin, because Cursor has no plugin directory inside a project. The rule goes to `.cursor/rules/hartlib.mdc`, the agents to `.cursor/agents/`, the hook to `.cursor/hooks.json`, the MCP entry to `.cursor/mcp.json`, and the skills to `.agents/skills/`.

## What it cannot do

- Cursor cannot run a command for a header or read `keys.json`. It signs in with OAuth by default. `--auth env` sends `Bearer ${env:HARTLIB_KEY}`, which works only if `HARTLIB_KEY` is set where Cursor starts. `--auth inline` writes the lane's key into `~/.cursor/mcp.json` and sets the file to mode 600.
- Commands exist only in plugins, so a project install has none.
- The `sessionStart` hook is fire-and-forget, and Cloud Agents do not run it at the start of a session.
- Automations are created in the Cloud Agents dashboard; `SCHEDULES.md` in the plugin has the prompts and the cron expressions.
- The server needs one approval: the editor asks, and `cursor-agent mcp enable hartlib` does it for the CLI.

## Check it

```
cursor-agent mcp list       # hartlib
node installer/hartlib.mjs doctor cursor
```
In the editor, Customize shows the plugin with its rule, commands and agents.

## Verified

With cursor-agent 2026.11.22 and an isolated home: `cursor-agent mcp list` lists `hartlib` from the installed `mcp.json`, and its merge with the settings Cursor itself writes into `cli-config.json` was seen to hold. The plugin, hook, rule and subagent formats are from Cursor's documentation, which cursor.com/docs now serves from docs.grok.com/build/agents-window, read on 1 December 2026. Not run: the plugin loading in the editor, and a live session.
