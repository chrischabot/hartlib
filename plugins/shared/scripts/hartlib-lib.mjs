// Shared by the header helper, the session-start hook and the Pi extension.
import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export const ENDPOINT = process.env.HARTLIB_URL || "https://hartlib.example.com/mcp"
export const keysFile = () => join(homedir(), ".config", "hartlib", "keys.json")

/** The key for one lane: HARTLIB_KEY if set, otherwise the lane's entry in ~/.config/hartlib/keys.json. */
export function laneKey(lane) {
  if (process.env.HARTLIB_KEY) return { key: process.env.HARTLIB_KEY, source: "HARTLIB_KEY" }
  try {
    const key = JSON.parse(readFileSync(keysFile(), "utf8"))[lane]
    if (typeof key === "string" && key) return { key, source: keysFile() }
  } catch {
    /* no file, or not JSON: no key */
  }
  return undefined
}

export const flag = (name, argv = process.argv) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}

/**
 * How many notices wait for the lane, asked without calling a tool so that the lane is not marked active.
 * GET /notices is optional on the server: anything but a JSON {count} within 1.5 s counts as "unknown".
 */
export async function waiting(lane) {
  const found = laneKey(lane)
  if (!found) return undefined
  try {
    const res = await fetch(new URL("/notices", ENDPOINT), {
      headers: { authorization: `Bearer ${found.key}`, accept: "application/json" },
      signal: AbortSignal.timeout(1500),
    })
    if (!res.ok) return undefined
    const body = await res.json()
    return Number.isInteger(body.count) ? body.count : undefined
  } catch {
    return undefined
  }
}

export function reminder(lane, count) {
  const notices =
    count > 0
      ? ` ${count} notice${count === 1 ? " is" : "s are"} waiting for this lane in the library: say so to the user in one line, and take them up only if this session is for library work.`
      : ""
  return (
    `Hartlib, the research library, is connected over MCP as \`hartlib\` (lane: ${lane}). ` +
    "If the user asked for research to be kept in the library, a product or market question, or work on the library itself, call its `brief` tool before anything else and follow the handbook it names. " +
    "If the session is about fixing, building, debugging or running something, you may search the library, but file nothing in it unless the user asks. " +
    "Otherwise ignore this note." +
    notices
  )
}
