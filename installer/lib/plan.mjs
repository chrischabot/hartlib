// What each harness gets, and where: plan() lists the operations of an install, in the four kinds that hartlib.mjs names.

import { existsSync } from "node:fs"
import { join } from "node:path"
import { addTo, allow, disallow, dropIn, hook, isObject, removeFrom, setIn, unhook } from "./edits.mjs"
import { textOf } from "./files.mjs"
import { bearer, marker, packageTree, scripts } from "./package.mjs"
import { codexAgent, command, cursorRule, opencodeAgent, quoted, schedulesDoc, shell } from "./render.mjs"
import { agents, prompts, ruleText, skillFiles, skillNames } from "./sources.mjs"

export function plan(ctx) {
  const { harness: h, lane } = ctx
  const g = ctx.scope === "global"
  const P = (...p) => join(ctx.project, ...p)
  const H = (...p) => join(ctx.home, ...p)
  const ops = []
  const notes = []
  const tree = (path, files, extra = {}) => ops.push({ kind: "tree", path, files, ...extra })
  const file = (path, content) => ops.push({ kind: "file", path, content })
  const merge = (path, edit, undo, mode) => ops.push({ kind: "json", path, edit, undo, mode })
  const block = (path, style, body, opening) => ops.push({ kind: "block", path, style, body, opening })
  const sharedSkills = (root) => {
    for (const n of skillNames()) tree(join(root, "skills", n), skillFiles(n), { shared: true })
  }
  const agentsRoot = g ? H(".agents") : P(".agents")
  // What install keeps beside the config files of a harness that has no package directory of its own.
  const support = () =>
    new Map([...[...scripts(ctx)].map(([rel, c]) => [`scripts/${rel}`, c]), ["SCHEDULES.md", schedulesDoc(h)], ["hartlib.json", marker(ctx)]])
  let home
  let mcp // where the MCP entry lives and how to recognise it, for doctor

  if (h === "claude") {
    const dir = ctx.env.CLAUDE_CONFIG_DIR || H(".claude")
    home = g ? join(dir, "skills", "hartlib") : P(".claude", "skills", "hartlib")
    tree(home, packageTree("claude", ctx, { skills: true }))
    mcp = { path: join(home, ".mcp.json"), has: (j) => Boolean(j.mcpServers?.hartlib) }
    const rule = "mcp__plugin_hartlib_hartlib"
    if (ctx.allow) merge(g ? join(dir, "settings.json") : P(".claude", "settings.local.json"), allow(rule), disallow(rule))
    if (!g) notes.push("Claude Code loads a plugin from .claude/skills/ only when it is started in this directory and the folder is trusted.")
  }

  if (h === "codex") {
    const dir = g ? ctx.env.CODEX_HOME || H(".codex") : P(".codex")
    home = join(dir, "hartlib")
    tree(home, support())
    const script = (name) => shell(join(home, "scripts", name))
    const lines = ["[mcp_servers.hartlib]", `url = ${quoted(ctx.url)}`]
    if (ctx.auth === "helper") lines.push(`http_headers_helper = ${quoted(`node ${script("hartlib-headers.mjs")} --lane ${lane}`)}`)
    if (ctx.auth === "env") lines.push('bearer_token_env_var = "HARTLIB_KEY"')
    // Only the library's own tools, so that a headless run is not refused them.
    if (ctx.allow) lines.push('default_tools_approval_mode = "approve"')
    block(join(dir, "config.toml"), "toml", lines.join("\n"))
    mcp = { path: join(dir, "config.toml"), has: (text) => text.includes("[mcp_servers.hartlib]") }
    merge(
      join(dir, "hooks.json"),
      hook("SessionStart", {
        matcher: "startup|clear|compact",
        hooks: [
          {
            type: "command",
            command: `node ${script("hartlib-hook.mjs")} --harness codex --lane ${lane}`,
            statusMessage: "Checking the Hartlib library",
            timeout: 5,
          },
        ],
      }),
      unhook("SessionStart"),
    )
    for (const a of agents()) file(join(dir, "agents", `${a.name}.toml`), codexAgent(a))
    // Custom prompts are read from the Codex home only, never from a project.
    if (g) for (const p of prompts()) file(join(dir, "prompts", `hartlib-${p.name}.md`), command(p, "codex"))
    // Every version of the rule has opened with these words. A section that does not was put in the user's own.
    block(g ? join(dir, "AGENTS.md") : P("AGENTS.md"), "md", ruleText(), "Hartlib is the owner's research library")
    sharedSkills(agentsRoot)
    notes.push("Codex runs a new hook only after you trust it: open codex once and accept it under /hooks.")
    if (/^\[\[?hooks[.\]]/m.test(textOf(join(dir, "config.toml")) ?? ""))
      notes.push("config.toml declares hooks too; Codex loads both files and warns about it at startup.")
    if (!g) notes.push("Codex reads a project's .codex/ only after you trust the project.")
  }

  if (h === "cursor") {
    const entry =
      ctx.auth === "oauth" ? { url: ctx.url } : { url: ctx.url, headers: { Authorization: ctx.auth === "env" ? "Bearer ${env:HARTLIB_KEY}" : bearer(ctx) } }
    const mcpPath = g ? H(".cursor", "mcp.json") : P(".cursor", "mcp.json")
    if (g) {
      home = H(".cursor", "plugins", "local", "hartlib")
      tree(home, packageTree("cursor", ctx, { skills: false }))
    } else {
      home = P(".cursor", "hartlib")
      tree(home, support())
      file(P(".cursor", "rules", "hartlib.mdc"), cursorRule())
      for (const a of agents()) file(P(".cursor", "agents", `${a.name}.md`), a.text)
      // Project hooks run from the project root.
      merge(
        P(".cursor", "hooks.json"),
        (o) => ({ version: 1, ...hook("sessionStart", { command: `node .cursor/hartlib/scripts/hartlib-hook.mjs --harness cursor --lane ${lane}` })(o) }),
        unhook("sessionStart"),
      )
      notes.push("Cursor reads commands only from plugins, and has no plugin directory inside a project, so a project install has no commands.")
    }
    merge(
      mcpPath,
      (o) => setIn(o, ["mcpServers", "hartlib"], entry),
      (o) => dropIn(o, ["mcpServers", "hartlib"]),
      ctx.auth === "inline" ? 0o600 : undefined,
    )
    mcp = { path: mcpPath, has: (j) => Boolean(j.mcpServers?.hartlib) }
    const rule = "Mcp(hartlib:*)"
    if (ctx.allow)
      merge(
        g ? H(".cursor", "cli-config.json") : P(".cursor", "cli.json"),
        (o) => {
          const n = allow(rule)(o)
          return n.permissions.deny ? n : { ...n, permissions: { deny: [], ...n.permissions } }
        },
        (o) => {
          const n = disallow(rule)(o)
          return isObject(n.permissions) && Object.keys(n.permissions).length === 1 && Array.isArray(n.permissions.deny) && n.permissions.deny.length === 0
            ? dropIn(n, ["permissions"])
            : n
        },
      )
    sharedSkills(agentsRoot)
    notes.push("Approve the server once: the editor asks by itself; for cursor-agent run `cursor-agent mcp enable hartlib`.")
  }

  if (h === "agy") {
    home = g ? H(".gemini", "config", "plugins", "hartlib") : P(".agents", "plugins", "hartlib")
    // Inside a project Antigravity reads .agents/skills as well, so the plugin leaves the skills to that directory.
    tree(home, packageTree("agy", ctx, { skills: g }))
    if (!g) sharedSkills(agentsRoot)
    mcp = { path: join(home, "mcp_config.json"), has: (j) => Boolean(j.mcpServers?.hartlib) }
    // A plugin's server is named <plugin>_<server>.
    const rule = "mcp(hartlib_hartlib/*)"
    if (ctx.allow && g) merge(H(".gemini", "antigravity-cli", "settings.json"), allow(rule), disallow(rule))
    if (ctx.auth === "oauth") notes.push("Antigravity signs in to the library in the browser the first time the server connects.")
  }

  if (h === "pi") {
    const dir = g ? ctx.env.PI_CODING_AGENT_DIR || H(".pi", "agent") : P(".pi")
    home = join(dir, "hartlib")
    tree(home, packageTree("pi", ctx, { skills: false }))
    merge(
      join(dir, "settings.json"),
      (o) => addTo(o, "packages", "./hartlib"),
      (o) => removeFrom(o, "packages", "./hartlib"),
    )
    const entry = { url: ctx.url, description: "Hartlib research library: sources, facts and books. Call brief first." }
    if (ctx.auth === "helper") entry.headers = { Authorization: `!node ${shell(join(home, "scripts", "hartlib-headers.mjs"))} --lane ${lane} --format bearer` }
    if (ctx.auth === "env") entry.headers = { Authorization: "Bearer ${HARTLIB_KEY}" }
    merge(
      join(dir, "mcp.json"),
      (o) => setIn(o, ["mcpServers", "hartlib"], entry),
      (o) => dropIn(o, ["mcpServers", "hartlib"]),
    )
    mcp = { path: join(dir, "mcp.json"), has: (j) => Boolean(j.mcpServers?.hartlib) }
    sharedSkills(agentsRoot)
    if (ctx.auth === "oauth") notes.push("Pi signs in with `pi mcp login hartlib`.")
    if (!g) notes.push("Pi reads a project's .pi/ only after you trust the project.")
  }

  if (h === "opencode") {
    const dir = g ? join(ctx.env.XDG_CONFIG_HOME || H(".config"), "opencode") : P(".opencode")
    home = join(dir, "hartlib")
    tree(home, packageTree("opencode", ctx, { skills: false }))
    // opencode 1.x reads command/ and commands/ alike; keep to the one this machine already uses.
    const sub = (plural) => (!existsSync(join(dir, plural)) && existsSync(join(dir, plural.slice(0, -1))) ? plural.slice(0, -1) : plural)
    for (const p of prompts()) file(join(dir, sub("commands"), `hartlib-${p.name}.md`), command(p, "opencode"))
    for (const a of agents()) file(join(dir, sub("agents"), `${a.name}.md`), opencodeAgent(a))
    const base = g ? dir : ctx.project
    const cfg =
      existsSync(join(base, "opencode.jsonc")) && !existsSync(join(base, "opencode.json")) ? join(base, "opencode.jsonc") : join(base, "opencode.json")
    const rule = g ? join(home, "rule.md") : ".opencode/hartlib/rule.md"
    const entry = { type: "remote", url: ctx.url, enabled: true }
    if (ctx.auth !== "oauth") Object.assign(entry, { oauth: false, headers: { Authorization: ctx.auth === "env" ? "Bearer {env:HARTLIB_KEY}" : bearer(ctx) } })
    // opencode 2 nests servers under mcp.servers and has no `enabled`; follow whichever form the file already uses.
    const v2 = (o) => isObject(o.mcp?.servers)
    const where = (o) => (v2(o) ? ["mcp", "servers", "hartlib"] : ["mcp", "hartlib"])
    merge(
      cfg,
      (o) => {
        const first = Object.keys(o).length === 0 ? { $schema: "https://opencode.ai/config.json" } : {}
        const { enabled, ...rest } = entry
        return addTo(setIn({ ...first, ...o }, where(o), v2(o) ? rest : entry), "instructions", rule)
      },
      (o) => {
        const next = removeFrom(dropIn(dropIn(o, ["mcp", "servers", "hartlib"]), ["mcp", "hartlib"]), "instructions", rule)
        return Object.keys(next).every((k) => k === "$schema") ? {} : next
      },
      ctx.auth === "inline" ? 0o600 : undefined,
    )
    mcp = { path: cfg, has: (j) => Boolean(j.mcp?.hartlib ?? j.mcp?.servers?.hartlib) }
    sharedSkills(agentsRoot)
    if (ctx.auth === "oauth") notes.push("opencode signs in with `opencode mcp auth hartlib`.")
  }

  return { ops, notes, home, mcp }
}
