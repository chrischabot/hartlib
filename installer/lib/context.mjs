// What one run knows about one harness: its scope, lane, key and way to authenticate.

import { readFileSync } from "node:fs"
import { join, resolve, sep } from "node:path"
import { AUTH, ENDPOINT, LANE } from "./base.mjs"
import { plan } from "./plan.mjs"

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

/** What an earlier install of this harness chose: its address, lane and way to authenticate. */
function chosen(ctx) {
  try {
    return JSON.parse(readFileSync(join(plan(ctx).home, "hartlib.json"), "utf8"))
  } catch {
    return {}
  }
}

export function context(h, o) {
  const scope = o.project ? "project" : "global"
  const ctx = {
    harness: h,
    scope,
    env: o.env,
    home: o.home,
    project: o.project ? resolve(o.project) : undefined,
    lane: LANE[h],
    url: ENDPOINT,
    auth: "oauth",
    dryRun: o.dryRun,
  }
  const before = o.whole ? {} : chosen(ctx)
  ctx.lane = o.lane ?? before.lane ?? ctx.lane
  ctx.named = o.url ?? before.url
  ctx.url = ctx.named ?? ENDPOINT
  ctx.allow = o.allow && before.allow !== false
  ctx.key = laneKey(ctx, ctx.lane)
  const usual = h === "pi" && !ctx.key ? "oauth" : AUTH[h][0]
  ctx.auth = o.auth === "auto" ? usual : (o.auth ?? (AUTH[h].includes(before.auth) ? before.auth : usual))
  return ctx
}

/** Paths in the report are shown from the project or the home directory, which keeps the lines readable. */
export const tidy = (ctx, line) => (ctx.project ? line.replaceAll(ctx.project + sep, "./") : line).replaceAll(ctx.home + sep, "~/")
