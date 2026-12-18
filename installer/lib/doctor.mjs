// The doctor command: says what is installed, whether its MCP entry and key are there, and whether the server answers.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { delimiter, dirname, join } from "node:path"
import { AUTH, BINARY, ENDPOINT, VERSION } from "./base.mjs"
import { installed } from "./commands.mjs"
import { context, keysFile, laneKey } from "./context.mjs"
import { textOf } from "./files.mjs"
import { plan } from "./plan.mjs"

async function probe(url, key) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "hartlib-doctor", version: VERSION } },
      }),
      signal: AbortSignal.timeout(5000),
    })
    return res.status
  } catch {
    return undefined
  }
}

const onPath = (name, env) => (env.PATH ?? "").split(delimiter).some((d) => d && existsSync(join(d, name)))

/** Reports on each harness; returns false only when something that is installed is broken. */
export async function doctor(list, o, log) {
  let sound = true
  const scopesOf = (o) => (o.project ? [{ ...o }, { ...o, project: undefined }] : [o])
  // The address asked about is the one the harnesses were given.
  const url = o.url ?? list.flatMap((h) => scopesOf(o).map((s) => context(h, s).named)).find(Boolean) ?? ENDPOINT
  const open = await probe(url)
  log(
    open === undefined
      ? `server: ${url} is not reachable yet (this does not affect the install)`
      : open === 401
        ? `server: ${url} answers and asks for credentials`
        : `server: ${url} answers (HTTP ${open})`,
  )
  const keys = keysFile({ home: o.home })
  if (existsSync(keys) && (statSync(keys).mode & 0o077) !== 0) log(`keys: ${keys} is readable by others; chmod 600 it`)

  for (const h of list) {
    const found = scopesOf(o).filter((s) => installed(h, s))
    log(`${h}:${onPath(BINARY[h], o.env) ? "" : ` (${BINARY[h]} is not on PATH)`}`)
    if (!found.length) {
      log(`  not installed (node installer/hartlib.mjs install ${h})`)
      continue
    }
    for (const s of found) {
      const ctx = context(h, s)
      const { home, mcp } = plan(ctx)
      let made = {}
      try {
        made = JSON.parse(readFileSync(join(home, "hartlib.json"), "utf8"))
      } catch {
        /* reported below as lane unknown */
      }
      const lane = made.lane ?? ctx.lane
      log(`  installed (${ctx.scope}) in ${home}, lane ${lane}, auth ${made.auth ?? "unknown"}`)
      let entry = false
      try {
        const text = textOf(mcp.path)
        entry = text !== undefined && mcp.has(mcp.path.endsWith(".toml") ? text : JSON.parse(text))
      } catch {
        /* unreadable counts as missing */
      }
      log(entry ? `  MCP entry: present in ${mcp.path}` : `  MCP entry: MISSING from ${mcp.path}`)
      if (!entry) sound = false
      const key = laneKey(ctx, lane)
      if (made.auth === "oauth")
        log(
          `  key: not used, ${h} signs in with OAuth${key ? ` (a key for '${lane}' exists; --auth ${AUTH[h].find((a) => a !== "oauth") ?? "oauth"} would send it)` : ""}`,
        )
      else if (!key) log(`  key: none for lane '${lane}' (add it to ${keys} or set HARTLIB_KEY)`)
      else {
        const status = open === undefined ? undefined : await probe(url, key.key)
        log(
          `  key: found in ${key.source}${status === undefined ? "" : status === 401 || status === 403 ? `, but the server refuses it (HTTP ${status})` : `, and the server accepts it (HTTP ${status})`}`,
        )
      }
      if (h === "claude") {
        const dir = join(dirname(home))
        const loose = existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith("hartlib-")) : []
        if (loose.length)
          log(`  warning: ${dir} also holds ${loose.length} hartlib-* skills from an earlier hand install; remove them, or each skill is listed twice`)
      }
    }
  }
  return sound
}
