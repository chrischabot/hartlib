// An install that is already there: installing again changes nothing, and doctor reports on it.

import { rmSync } from "node:fs"
import { CLOSED, check, H, HARNESSES, HOME, put, run, same, snapshot, text } from "./support.mjs"

// ---------- running it twice ----------
export function installTwice() {
  const before = snapshot(HOME)
  const r = run(["install", "all"])
  check("second install exits 0", r.code === 0, r.out)
  check("second install has nothing to change", (r.out.match(/nothing to change/g) ?? []).length === HARNESSES.length, r.out)
  check("second install leaves every file as it was", same(snapshot(HOME), before))
}

// ---------- doctor ----------
export function doctor() {
  const r = run(["doctor", "--url", CLOSED])
  check("doctor exits 0 while the server is not deployed", r.code === 0, r.out)
  check("doctor says the server is not reachable yet", r.out.includes("is not reachable yet"), r.out)
  check(
    "doctor finds all six installed",
    (r.out.match(/installed \(global\)/g) ?? []).length === 6 && (r.out.match(/MCP entry: present/g) ?? []).length === 6,
    r.out,
  )
  check(
    "doctor finds a key where one is used",
    (r.out.match(/key: found in/g) ?? []).length === 3 && (r.out.match(/signs in with OAuth/g) ?? []).length === 3,
    r.out,
  )

  const saved = text(H(".cursor", "mcp.json"))
  rmSync(H(".cursor", "mcp.json"))
  const broken = run(["doctor", "cursor", "--url", CLOSED])
  check("doctor fails when an installed harness lost its MCP entry", broken.code === 1 && broken.out.includes("MISSING"), broken.out)
  put(H(".cursor", "mcp.json"), saved)
}
