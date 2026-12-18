// What the tests share: a temporary home that already holds the user's own files, ways to run the installer in it, and
// the count of what passed. Importing it makes that home.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const CLI = join(REPO, "installer", "hartlib.mjs")
export const ROOT = mkdtempSync(join(tmpdir(), "hartlib-test-"))
export const HOME = join(ROOT, "home")
export const PROJECT = join(ROOT, "project")
export const HARNESSES = ["claude", "codex", "agy", "cursor", "pi", "opencode"]
export const LIBRARY = "https://hartlib.example.com/mcp"
export const CLOSED = "http://127.0.0.1:9/mcp" // nothing listens here: the server "is not deployed yet"

if (resolve(HOME) === resolve(homedir()) || !HOME.startsWith(tmpdir())) throw new Error("refusing to test outside a temporary directory")
mkdirSync(HOME)
mkdirSync(PROJECT)

export const count = { passed: 0, failed: 0 }
export const check = (name, ok, detail = "") => {
  if (ok) count.passed++
  else {
    count.failed++
    console.log(`FAIL  ${name}${detail ? `\n      ${String(detail).slice(0, 600)}` : ""}`)
  }
}

// Only PATH and the fake HOME reach the installer, so no CODEX_HOME or CLAUDE_CONFIG_DIR of the real user can leak in.
export const env = (extra = {}) => ({ PATH: process.env.PATH, HOME, HARTLIB_URL: LIBRARY, ...extra })
export const run = (args, extra) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { env: env(extra), encoding: "utf8" })
  return { code: r.status, out: r.stdout + r.stderr }
}
export const node = (file, args, extra) => spawnSync(process.execPath, [file, ...args], { env: env(extra), encoding: "utf8" })

export const H = (...p) => join(HOME, ...p)
export const P = (...p) => join(PROJECT, ...p)
export const text = (p) => readFileSync(p, "utf8")
export const data = (p) => JSON.parse(text(p))
export const put = (p, content) => {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`)
}
export const list = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : [])

/** Every file under dir with a hash of its content, to compare the state before and after a command. */
export function snapshot(dir, out = {}, base = dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) snapshot(p, out, base)
    else out[p.slice(base.length)] = createHash("sha256").update(readFileSync(p)).digest("hex")
  }
  return out
}
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export const SKILLS = readdirSync(join(REPO, "handbook", "skills"))
  .filter((n) => n.startsWith("hartlib-"))
  .sort()
export const PROMPTS = readdirSync(join(REPO, "handbook", "prompts"))
  .filter((n) => n.endsWith(".md"))
  .map((n) => n.slice(0, -3))
  .sort()
export const STANCE = "You are the researcher. Hartlib is the library"
const KEYS = { claude: "k-claude", codex: "k-codex", gemini: "k-gemini", cursor: "k-cursor", pi: "k-pi", opencode: "k-opencode" }

// What the user already had. Each of these must survive install and come back unchanged after uninstall.
export const SEED = {
  [H(".claude", "settings.json")]: { permissions: { allow: ["Bash(ls:*)"] }, model: "opus" },
  [H(".codex", "config.toml")]: 'model = "gpt"\n\n[mcp_servers.other]\ncommand = "other"\n',
  [H(".codex", "hooks.json")]: { hooks: { SessionStart: [{ hooks: [{ type: "command", command: "echo mine" }] }] } },
  [H(".codex", "AGENTS.md")]: "# Mine\n\nKeep this.\n",
  [H(".cursor", "mcp.json")]: { mcpServers: { other: { url: "https://example.com/mcp" } } },
  [H(".pi", "agent", "settings.json")]: { theme: "dark", packages: [{ source: "npm:other", extensions: [] }] },
  [H(".pi", "agent", "mcp.json")]: { mcpServers: { other: { command: "other" } } },
  [H(".config", "opencode", "opencode.json")]: {
    $schema: "https://opencode.ai/config.json",
    mcp: { other: { type: "local", command: ["other"], enabled: true } },
    instructions: ["mine.md"],
  },
}
for (const [p, v] of Object.entries(SEED)) put(p, v)
put(H(".config", "hartlib", "keys.json"), KEYS)
chmodSync(H(".config", "hartlib", "keys.json"), 0o600)
export const seeded = snapshot(HOME)

export const skillsMatchHandbook = (dir, names = SKILLS) =>
  same(
    list(dir).filter((n) => n.startsWith("hartlib-")),
    names,
  ) && names.every((n) => Buffer.compare(readFileSync(join(dir, n, "SKILL.md")), readFileSync(join(REPO, "handbook", "skills", n, "SKILL.md"))) === 0)
