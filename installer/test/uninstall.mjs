// Uninstalling from the home directory: ours goes, and what the user had comes back.

import { existsSync } from "node:fs"
import { check, data, H, HARNESSES, HOME, run, SEED, same, skillsMatchHandbook, snapshot, text } from "./support.mjs"

// ---------- uninstall ----------
export function uninstall() {
  const one = run(["uninstall", "codex"])
  check("uninstall codex exits 0", one.code === 0, one.out)
  check(
    "uninstall codex gives the config back",
    text(H(".codex", "config.toml")).trim() === SEED[H(".codex", "config.toml")].trim() &&
      same(data(H(".codex", "hooks.json")), SEED[H(".codex", "hooks.json")]) &&
      text(H(".codex", "AGENTS.md")).trim() === "# Mine\n\nKeep this.",
  )
  check(
    "uninstall codex removes its own files",
    !existsSync(H(".codex", "hartlib")) && !existsSync(H(".codex", "agents")) && !existsSync(H(".codex", "prompts")),
  )
  check(
    "uninstall codex keeps the skills another harness reads",
    skillsMatchHandbook(H(".agents", "skills")) && one.out.includes("another installed harness reads them"),
  )

  const dry = snapshot(HOME)
  check("uninstall --dry-run changes nothing", run(["uninstall", "all", "--dry-run"]).out.includes("would remove") && same(snapshot(HOME), dry))

  const all = run(["uninstall", "all"])
  check("uninstall all exits 0", all.code === 0, all.out)
  const rest = Object.keys(snapshot(HOME)).filter((f) => f.includes("hartlib") && !f.includes(".hartlib-bak-") && f !== "/.config/hartlib/keys.json")
  check("uninstall all leaves nothing of ours but the backups and the keys", rest.length === 0, rest)
  const back = Object.entries(SEED).filter(([p, v]) => !existsSync(p) || (typeof v === "string" ? text(p).trim() !== v.trim() : !same(data(p), v)))
  check(
    "uninstall all gives every config back as it was",
    back.length === 0,
    back.map(([p]) => p),
  )
  check("uninstall again has nothing to do", (run(["uninstall", "all"]).out.match(/nothing installed/g) ?? []).length === HARNESSES.length)
}
