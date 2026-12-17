// What one run knows about one harness: its scope, lane, key and way to authenticate.

import { readFileSync } from "node:fs"
import { join, resolve, sep } from "node:path"
import { AUTH, LANE } from "./base.mjs"

export const keysFile = (ctx) => join(ctx.home, ".config", "hartlib", "keys.json")

export function laneKey(ctx, lane) {
  if (ctx.env.HARTLIB_KEY) return { key: ctx.env.HARTLIB_KEY, source: "HARTLIB_KEY" }
  try {
    const key = JSON.parse(readFileSync(keysFile(ctx), "utf8"))[lane]
    if (typeof key === "string" && key) return { key, source: keysFile(ctx) }
  } catch {
    /* no file, or not JSON */
  }
  return undefined
}

export function context(h, o) {
  const scope = o.project ? "project" : "global"
  const ctx = {
    harness: h,
    scope,
    env: o.env,
    home: o.home,
    project: o.project ? resolve(o.project) : undefined,
    lane: o.lane ?? LANE[h],
    url: o.url,
    allow: o.allow,
    dryRun: o.dryRun,
  }
  ctx.key = laneKey(ctx, ctx.lane)
  ctx.auth = o.auth && o.auth !== "auto" ? o.auth : h === "pi" && !ctx.key ? "oauth" : AUTH[h][0]
  return ctx
}

/** Paths in the report are shown from the project or the home directory, which keeps the lines readable. */
export const tidy = (ctx, line) => (ctx.project ? line.replaceAll(ctx.project + sep, "./") : line).replaceAll(ctx.home + sep, "~/")
