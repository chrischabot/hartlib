// What every other module here starts from: the directories of this repository, the six harnesses with their lanes and
// ways to authenticate, and the error that refuses a request.

import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const HANDBOOK = join(REPO, "handbook")
export const PLUGINS = join(REPO, "plugins")
export const ENDPOINT = "https://hartlib.example.com/mcp"
export const VERSION = "0.1.0"

export const HARNESSES = ["claude", "codex", "agy", "cursor", "pi", "opencode"]
export const LANE = { claude: "claude", codex: "codex", agy: "gemini", cursor: "cursor", pi: "pi", opencode: "opencode" }
export const BINARY = { claude: "claude", codex: "codex", agy: "agy", cursor: "cursor-agent", pi: "pi", opencode: "opencode" }
// The first mode is the default. helper: a command reads the key when the harness connects. env: the config names
// HARTLIB_KEY. oauth: no header, the harness signs in. inline: the key is written into the config.
export const AUTH = {
  claude: ["helper", "oauth"],
  codex: ["helper", "env", "oauth"],
  agy: ["oauth", "inline"],
  cursor: ["oauth", "env", "inline"],
  pi: ["helper", "env", "oauth"],
  opencode: ["oauth", "env", "inline"],
}
// These four read skills from the same directory (.agents/skills), so they share one copy.
export const SHARE_SKILLS = ["codex", "cursor", "pi", "opencode"]

export class Refusal extends Error {}
