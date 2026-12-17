# Pi

A Pi package in `~/.pi/agent/hartlib/`, named in `settings.json`, with the MCP entry in `mcp.json` and the skills in `~/.agents/skills/`.

| Piece | Where | What it does |
|---|---|---|
| Skills | `~/.agents/skills/hartlib-*/` | The eleven handbook skills. Pi reads this directory beside its own. |
| MCP server | `~/.pi/agent/mcp.json` | `mcpServers.hartlib` with the URL. When the lane has a key, the `Authorization` header is a `!command` that runs `scripts/hartlib-headers.mjs` at connect time. |
| Package | `~/.pi/agent/settings.json` | Adds `./hartlib` to `packages`. |
| Commands | package `prompts/hartlib-*.md` | The twelve handbook prompts as prompt templates: `/hartlib-research <question>`. |
| Extension | package `extensions/hartlib.ts` | Pi's stand-in for a session-start hook. Before the first prompt of a new session it adds one hidden message: the library is connected, and how many notices wait. |

`package.json` and `extensions/hartlib.ts` in this directory are the package's own files; the installer adds the prompts and the shared scripts.

## What it cannot do

- Pi has no command hooks; the extension does that work with `before_agent_start`.
- It has no subagents, so there is no researcher or reviewer agent. The skills `hartlib-research` and `hartlib-reviewing` hold the same method.
- It has no scheduler. `SCHEDULES.md` in the package gives cron lines for `pi -p`.
- An empty `Authorization` header would stop Pi from offering OAuth. So the installer decides once: if the lane has a key when you install, the header command is written; if not, no header is written and Pi signs in with `pi mcp login hartlib`. Add a key later and run `install pi` again.
- Pi reads a project's `.pi/` only after you trust the project.

## Check it

```
pi list                     # ./hartlib
pi mcp list                 # hartlib, with its state
```
In a session, `/mcp` shows the server and `/hartlib-look-up <question>` runs a template.

## Verified

With Pi 1.5.1 and an isolated agent directory: `pi list` shows the package and `pi mcp list` reads the entry. The extension's handlers were run under Node with a stand-in for Pi's API (one note on the first prompt, none on the second, none after a resume); this is in `installer/test.mjs`. The formats are from the documentation bundled with Pi 1.5.1 (`docs/mcp.md`, `packages.md`, `extensions.md`, `prompt-templates.md`, `skills.md`). Not run: the extension inside Pi, which needs a model login in the isolated directory.
