// Reads what the packages are made of: the handbook's skills and prompts, and the shared files in plugins/.

import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { HANDBOOK, PLUGINS, Refusal } from "./base.mjs"

const read = (...p) => readFileSync(join(...p), "utf8")

/** Every file under dir, as forward-slash paths relative to it. */
export function walk(dir, base = dir, out = new Map()) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".DS_Store") continue
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, base, out)
    else out.set(relative(base, p).split(sep).join("/"), readFileSync(p))
  }
  return out
}

/** Reads the few frontmatter fields the handbook uses: scalars, and the name of the first argument. */
function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text)
  if (!m) return { meta: {}, body: text }
  const meta = {}
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z_-]+):\s*(.+)$/.exec(line)
    if (kv) meta[kv[1]] = kv[2]
    const arg = /^\s+-\s+name:\s*(.+)$/.exec(line)
    if (arg && !meta.argument) meta.argument = arg[1]
  }
  return { meta, body: `${m[2].trim()}\n` }
}

export const skillNames = () =>
  readdirSync(join(HANDBOOK, "skills"))
    .filter((n) => n.startsWith("hartlib-"))
    .sort()
export const skillFiles = (name) => walk(join(HANDBOOK, "skills", name))

export const prompts = () =>
  readdirSync(join(HANDBOOK, "prompts"))
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => {
      const { meta, body } = frontmatter(read(HANDBOOK, "prompts", f))
      return { name: meta.name ?? f.slice(0, -3), description: meta.description ?? "", argument: meta.argument, body }
    })

export const agents = () =>
  ["researcher", "reviewer"].map((n) => {
    const text = read(PLUGINS, "shared", "agents", `${n}.md`)
    const { meta, body } = frontmatter(text)
    return { name: meta.name, description: meta.description, body, text }
  })

// The rule quotes the stance from the handbook, so the two cannot drift apart.
const stance = () =>
  read(HANDBOOK, "instructions.md")
    .split(/\n\s*\n/)[0]
    .trim()
export const ruleText = () => read(PLUGINS, "shared", "rule.md").replace("{{STANCE}}", stance())

export const fill = (p, value) => (p.argument ? p.body.replaceAll(`{${p.argument}}`, value) : p.body)

export const schedules = () =>
  JSON.parse(read(PLUGINS, "shared", "schedules.json")).map((s) => {
    if (!s.from) return s
    const p = prompts().find((x) => x.name === s.from)
    if (!p) throw new Refusal(`schedules.json names the prompt '${s.from}', which handbook/prompts does not have`)
    return { ...s, prompt: fill(p, s.argument ?? "").trim() }
  })
