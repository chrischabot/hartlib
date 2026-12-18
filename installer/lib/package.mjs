// Assembles the package of each harness in memory: a map from relative path to content.

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ENDPOINT, PLUGINS, REPO, VERSION } from "./base.mjs"
import { command, cursorRule, json, opencodeAgent, schedulesDoc, sidecar } from "./render.mjs"
import { agents, prompts, ruleText, schedules, skillFiles, skillNames, walk } from "./sources.mjs"

/** The harness's own files in plugins/<harness>/, with the lane and the endpoint filled in. */
function staticFiles(h, ctx) {
  const out = new Map()
  for (const [rel, buf] of walk(join(PLUGINS, h))) {
    if (rel !== "README.md") out.set(rel, buf.toString("utf8").replaceAll("{{LANE}}", ctx.lane).replaceAll(ENDPOINT, ctx.url))
  }
  return out
}

const put = (tree, prefix, files) => {
  for (const [rel, content] of files) tree.set(prefix + rel, content)
}
const addSkills = (tree) => {
  for (const n of skillNames()) put(tree, `skills/${n}/`, skillFiles(n))
}
/** The shared scripts, pointed at the endpoint this install uses. */
export const scripts = (ctx) =>
  new Map([...walk(join(PLUGINS, "shared", "scripts"))].map(([rel, buf]) => [rel, buf.toString("utf8").replaceAll(ENDPOINT, ctx.url)]))
export const marker = (ctx) =>
  json({ harness: ctx.harness, lane: ctx.lane, auth: ctx.auth, url: ctx.url, ...(ctx.allow ? {} : { allow: false }), version: VERSION })
const LOGO = () => readFileSync(join(REPO, "assets", "icon.svg"))
export const bearer = (ctx) => `Bearer ${ctx.key?.key ?? ""}`

/**
 * The package in the harness's native form. `skills` puts the handbook skills inside it; install leaves them out for
 * the harnesses that read the shared .agents/skills directory. `whole` adds what install keeps in config files.
 */
export function packageTree(h, ctx, { skills, whole = false }) {
  const t = h === "opencode" ? new Map() : staticFiles(h, ctx)
  const edit = (rel, change) => {
    const j = JSON.parse(t.get(rel))
    change(j)
    t.set(rel, json(j))
  }

  if (h === "claude") {
    if (ctx.auth === "oauth")
      edit(".mcp.json", (j) => {
        delete j.mcpServers.hartlib.headersHelper
      })
    for (const a of agents()) t.set(`agents/${a.name}.md`, a.text)
    for (const p of prompts()) t.set(`commands/${p.name}.md`, command(p, "claude"))
  }
  if (h === "cursor") {
    t.set("rules/hartlib.mdc", cursorRule())
    t.set("assets/logo.svg", LOGO())
    for (const a of agents()) t.set(`agents/${a.name}.md`, a.text)
    for (const p of prompts()) t.set(`commands/hartlib-${p.name}.md`, command(p, "cursor"))
    if (whole) t.set("mcp.json", json({ mcpServers: { hartlib: { url: ctx.url } } }))
  }
  if (h === "agy") {
    if (ctx.auth === "inline") {
      edit("mcp_config.json", (j) => {
        j.mcpServers.hartlib.headers = { Authorization: bearer(ctx) }
      })
      t.set("mcp_config.json", { content: t.get("mcp_config.json"), mode: 0o600 })
    }
    t.set("rules/AGENTS.md", ruleText())
    t.set("assets/logo.svg", LOGO())
    for (const a of agents()) t.set(`agents/${a.name}.md`, a.text)
    for (const s of schedules()) t.set(`sidecars/${s.id}/sidecar.json`, sidecar(s))
  }
  if (h === "pi") {
    for (const p of prompts()) t.set(`prompts/hartlib-${p.name}.md`, command(p, "pi"))
    if (skills)
      edit("package.json", (j) => {
        j.pi.skills = ["./skills"]
      })
  }
  if (h === "opencode") {
    t.set("rule.md", ruleText())
    if (whole) {
      for (const p of prompts()) t.set(`commands/hartlib-${p.name}.md`, command(p, "opencode"))
      for (const a of agents()) t.set(`agents/${a.name}.md`, opencodeAgent(a))
    }
  }
  if (h !== "opencode") put(t, "scripts/", scripts(ctx))
  if (skills) addSkills(t)
  t.set("SCHEDULES.md", schedulesDoc(h))
  if (!whole) t.set("hartlib.json", marker(ctx))
  return t
}
