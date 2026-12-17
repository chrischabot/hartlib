# Codex (CLI and app)

Codex has no single directory that carries everything, so the installer writes each piece where Codex reads it. The CLI and the ChatGPT desktop app share the Codex home, so one install serves both.

| Piece | Where | What it does |
|---|---|---|
| Skills | `~/.agents/skills/hartlib-*/` | The eleven handbook skills with their `agents/openai.yaml`. Invoke one with `$hartlib-research`. |
| MCP server | `~/.codex/config.toml`, between `# >>> hartlib >>>` marks | `[mcp_servers.hartlib]` with the URL, an `http_headers_helper` that reads the lane's key at connect time, and `default_tools_approval_mode = "approve"` for the library's own tools. |
| Agents | `~/.codex/agents/hartlib-researcher.toml`, `hartlib-reviewer.toml` | Custom agents Codex can spawn. They inherit the parent's MCP servers. |
| Hook | `~/.codex/hooks.json` | On `SessionStart` adds the note that the library is connected and how many notices wait. |
| Rule | `~/.codex/AGENTS.md`, between `<!-- >>> hartlib >>> -->` marks | The stance, for sessions that involve research. It works before the hook is trusted. |
| Commands | `~/.codex/prompts/hartlib-*.md` | The twelve handbook prompts as `/prompts:hartlib-research <question>`. Home directory only. |
| Scripts | `~/.codex/hartlib/` | The header helper, the hook, `SCHEDULES.md`. |

With `--project DIR` the same pieces go to `.codex/`, `.agents/skills/` and the project's `AGENTS.md`. The hook and the helper are named by absolute path, so do not commit a project's `.codex/config.toml` or `hooks.json`.

`plugin.json`, `mcp.json` and `hooks/hooks.json` in this directory are the same package as an Agent Plugin, for the app's Plugins Directory. `node installer/hartlib.mjs build codex --out DIR` completes it and writes the marketplace file; `codex plugin marketplace add DIR` makes it installable in the app. Use one form or the other, or every skill is listed twice.

## What it cannot do

- Codex runs a new hook only after you review it. Open `codex` once and trust it under `/hooks`. Until then the rule in `AGENTS.md` carries the reminder.
- Custom prompts are deprecated in favour of skills and are read from the Codex home only, so a project install has no commands.
- A custom agent cannot have MCP servers of its own, and the plugin form cannot carry agents at all.
- Scheduled tasks are created in the app; their file format is not documented, so `SCHEDULES.md` gives the prompts to paste.
- The plugin form signs in with OAuth; it has no place for a header command.

## Check it

```
codex mcp get hartlib       # url, http_headers_helper, default_tools_approval_mode: approve
node installer/hartlib.mjs doctor codex
```
In a session, `/hooks` lists the hook and `$hartlib-research` starts the skill.

## Verified

With codex-cli 0.172.0 and an isolated `CODEX_HOME`: `codex mcp get hartlib` reads the entry as `streamable_http` with the helper and the approval mode. The hook, agent, skill and plugin formats are from developers.openai.com/codex (hooks, subagents, skills, MCP, plugins/build), read on 1 December 2026. For custom prompts only this was checked: the 0.172 binary still contains the `/prompts:` command. Not run: a live session.
