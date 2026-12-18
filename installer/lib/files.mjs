// Reading and writing: carries out one operation of a plan, or undoes it, and backs up a file that holds other things.

import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, sep } from "node:path"
import { Refusal } from "./base.mjs"
import { blockIn, isObject, withBlock, withoutBlock } from "./edits.mjs"
import { json } from "./render.mjs"
import { skillNames, walk } from "./sources.mjs"

export const exists = (p) => {
  try {
    lstatSync(p)
    return true
  } catch {
    return false
  }
}
const isLink = (p) => {
  try {
    return lstatSync(p).isSymbolicLink()
  } catch {
    return false
  }
}
export const textOf = (p) => (existsSync(p) ? readFileSync(p, "utf8") : undefined)
export const part = (v) => (isObject(v) && "content" in v ? v : { content: v })
const same = (path, content) => existsSync(path) && Buffer.compare(readFileSync(path), Buffer.from(content)) === 0

function readJson(path) {
  const text = textOf(path)
  if (text === undefined || !text.trim()) return {}
  let v
  try {
    v = JSON.parse(text)
  } catch {
    throw new Refusal(`${path} is not plain JSON (comments are not merged); fix it or move it away, then run again`)
  }
  if (!isObject(v)) throw new Refusal(`${path} does not hold a JSON object`)
  return v
}

export function write(path, content, mode) {
  mkdirSync(dirname(path), { recursive: true })
  const keep = existsSync(path) ? statSync(path).mode & 0o777 : undefined
  writeFileSync(path, content)
  if (mode ?? keep) chmodSync(path, mode ?? keep)
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)
function backup(path) {
  const to = `${path}.hartlib-bak-${stamp()}`
  copyFileSync(path, to)
  return to
}

/** Removes directories that our removal left empty, without going above `stop`. */
function prune(dir, stop) {
  while (dir.startsWith(stop + sep) && existsSync(dir) && readdirSync(dir).length === 0) {
    rmdirSync(dir)
    dir = dirname(dir)
  }
}

function filesUnder(dir) {
  return existsSync(dir) && statSync(dir).isDirectory() ? [...walk(dir).keys()] : []
}

/** Skills inside a directory of ours that the handbook does not have: the user's own, or one the handbook has since dropped. */
const strangers = (op) => {
  const named = new Set(skillNames())
  return [...new Set(filesUnder(op.path).map((rel) => rel.match(/^skills[\\/]([^\\/]+)[\\/]/)?.[1]))].filter((name) => name && !named.has(name))
}
const keptSkills = (op, names) =>
  `kept    ${names.map((name) => join(op.path, "skills", name)).join(", ")} (not from the handbook; delete by hand what you do not want)`

/** What one operation would do, and (unless dry) doing it. Returns a line or two for the report, or nothing if unchanged. */
export function apply(op, ctx) {
  const dry = ctx.dryRun
  if (op.kind === "tree") {
    if (isLink(op.path)) return `kept    ${op.path} (a link, left as it is)`
    const others = strangers(op)
    const stale = filesUnder(op.path).filter((rel) => !op.files.has(rel) && !others.some((name) => rel.startsWith(join("skills", name) + sep)))
    const changed = [...op.files].filter(([rel, v]) => !same(join(op.path, rel), part(v).content))
    const kept = others.length ? keptSkills(op, others) : undefined
    if (!stale.length && !changed.length) return kept
    const verb = exists(op.path) ? "update" : "create"
    if (!dry) {
      for (const rel of stale) rmSync(join(op.path, rel))
      for (const [rel, v] of changed) write(join(op.path, rel), part(v).content, part(v).mode)
    }
    return [`${verb}  ${op.path}/ (${op.files.size} files)`, ...(kept ? [kept] : [])]
  }
  if (op.kind === "file") {
    if (same(op.path, op.content)) return undefined
    const verb = exists(op.path) ? "update" : "create"
    if (!dry) write(op.path, op.content)
    return `${verb}  ${op.path}`
  }
  const had = existsSync(op.path)
  let next
  if (op.kind === "json") {
    const cur = readJson(op.path)
    const edited = op.edit(cur)
    if (had && JSON.stringify(edited) === JSON.stringify(cur)) return undefined
    next = json(edited)
  } else {
    const cur = textOf(op.path) ?? ""
    if (op.style === "toml" && withoutBlock(cur, "toml").includes("[mcp_servers.hartlib]")) {
      throw new Refusal(`${op.path} already has an [mcp_servers.hartlib] table that this installer did not write; remove it, then run again`)
    }
    const held = blockIn(cur, op.style)
    if (op.opening && held && !held.startsWith(op.opening)) return `kept    ${op.path} (its Hartlib section is in your own words)`
    next = withBlock(cur, op.style, op.body)
    if (next === cur) return undefined
  }
  const saved = had && !dry ? backup(op.path) : undefined
  if (!dry) write(op.path, next, op.mode)
  return `${had ? "update" : "create"}  ${op.path}${saved ? ` (backup: ${saved})` : had ? " (backed up first)" : ""}`
}

export function remove(op, ctx, keepShared) {
  const dry = ctx.dryRun
  const stop = ctx.scope === "global" ? ctx.home : ctx.project
  if (op.kind === "tree" || op.kind === "file") {
    if (!exists(op.path)) return undefined
    if (op.shared && keepShared) return undefined
    const others = op.kind === "tree" && !isLink(op.path) ? strangers(op) : []
    if (others.length) {
      const ours = filesUnder(op.path).filter((rel) => !others.some((name) => rel.startsWith(join("skills", name) + sep)))
      if (!dry)
        for (const rel of ours) {
          rmSync(join(op.path, rel))
          prune(dirname(join(op.path, rel)), stop)
        }
      return [...(ours.length ? [`remove  ${ours.length} files in ${op.path}/`] : []), keptSkills(op, others)]
    }
    if (!dry) {
      rmSync(op.path, { recursive: true, force: true })
      prune(dirname(op.path), stop)
    }
    return `remove  ${op.path}${op.kind === "tree" ? "/" : ""}`
  }
  if (!existsSync(op.path)) return undefined
  let next
  if (op.kind === "json") {
    const cur = readJson(op.path)
    const undone = op.undo(cur)
    if (JSON.stringify(undone) === JSON.stringify(cur)) return undefined
    next = Object.keys(undone).length ? json(undone) : ""
  } else {
    const cur = readFileSync(op.path, "utf8")
    next = withoutBlock(cur, op.style)
    if (next === cur) return undefined
  }
  if (next === "") {
    // Nothing but our entries was in it.
    if (!dry) {
      rmSync(op.path)
      prune(dirname(op.path), stop)
    }
    return `remove  ${op.path}`
  }
  const saved = dry ? undefined : backup(op.path)
  if (!dry) write(op.path, next)
  return `update  ${op.path}${saved ? ` (backup: ${saved})` : " (backed up first)"}`
}
