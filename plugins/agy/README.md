# Antigravity (`agy`)

One plugin directory, `~/.gemini/config/plugins/hartlib/` (or `.agents/plugins/hartlib/` in a project). The CLI, the app and the IDE all load plugins from there.

| Piece | Where | What it does |
|---|---|---|
| Skills | `skills/hartlib-*/` | The eleven handbook skills. Each also runs as a slash command: `/hartlib-research <question>`. |
| MCP server | `mcp_config.json` | The server, which Antigravity names `hartlib_hartlib`. No header by default: Antigravity signs in with OAuth in the browser. |
| Agents | `agents/` | `hartlib-researcher` and `hartlib-reviewer`, usable as subagents or with `agy --agent hartlib-researcher`. |
| Hook | `hooks.json` | On `SessionStart` injects a system message: the library is connected, and how many notices wait. |
| Rule | `rules/AGENTS.md` | Always on while the plugin is enabled: the stance, for sessions that involve research. |
| Automations | `sidecars/hartlib-*/sidecar.json` | Take requests hourly, run sweeps daily, keep the library weekly. They are off until you turn them on in the Automations tab. |
| Permission | `~/.gemini/antigravity-cli/settings.json` | Adds `mcp(hartlib_hartlib/*)` to `permissions.allow` for headless runs. `--no-allow` leaves it out. |

The default lane is `gemini`.

## What it cannot do

- `mcp_config.json` takes neither an environment variable nor a command for a header. The choices are OAuth, the default, or `--auth inline`, which writes the lane's key from `keys.json` into the plugin's `mcp_config.json` with mode 600. Run `install agy --auth inline` again after a key changes.
- There are no custom slash commands apart from skills, so the twelve handbook prompts are not installed. The skills cover the same requests.
- In a project the plugin leaves the skills to `.agents/skills/`, which Antigravity also reads, so that no skill is listed twice. Automations and the permission rule are installed in the home directory only.

## Check it

```
agy plugin list
agy plugin validate --strict ~/.gemini/config/plugins/hartlib
agy agents                  # lists hartlib-researcher and hartlib-reviewer
```

## Verified

With agy 1.5.21: `agy plugin validate --strict` passes on the installed and the built plugin and counts 11 skills, 2 agents, 1 rule, 1 hook, 1 MCP server and 3 sidecars. The formats are from antigravity.google/docs (plugins, build-plugins, hooks, MCP, rules, sidecars), read on 1 December 2026. Not run: a live session, and the OAuth sign-in, which needs the server.
