// The packages that build assembles, checked with the harness CLIs as well when HARTLIB_TEST_BINARIES is set.

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { check, data, env, H, HARNESSES, HOME, ROOT, run, same, skillsMatchHandbook, snapshot } from "./support.mjs"

// ---------- build ----------
export function build() {
  const out = join(ROOT, "out")
  const r = run(["build", "all", "--out", out])
  check("build exits 0", r.code === 0, r.out)
  check(
    "build: every package carries the skills",
    HARNESSES.every((h) => skillsMatchHandbook(join(out, h, "skills"))),
  )
  check(
    "build: Claude Code marketplace",
    data(join(out, ".claude-plugin", "marketplace.json")).plugins[0].source === "./claude" && existsSync(join(out, "claude", ".claude-plugin", "plugin.json")),
  )
  check(
    "build: Codex marketplace and portable plugin",
    data(join(out, ".agents", "plugins", "marketplace.json")).plugins[0].source.path === "./codex" &&
      data(join(out, "codex", "mcp.json")).mcpServers.hartlib.type === "streamable-http",
  )
  check(
    "build: Cursor plugin carries its MCP entry, Pi package names its skills",
    Boolean(data(join(out, "cursor", "mcp.json")).mcpServers.hartlib) && same(data(join(out, "pi", "package.json")).pi.skills, ["./skills"]),
  )
  check(
    "build does not touch the home directory",
    !Object.keys(snapshot(HOME)).some((f) => f.includes("hartlib") && !f.includes(".hartlib-bak-") && f !== "/.config/hartlib/keys.json"),
  )

  if (process.env.HARTLIB_TEST_BINARIES) {
    const has = (bin) => spawnSync("which", [bin]).status === 0
    const tool = (bin, args) =>
      spawnSync(bin, args, { env: env({ CLAUDE_CONFIG_DIR: H(".claude"), CODEX_HOME: H(".codex") }), encoding: "utf8", timeout: 120000 })
    if (has("claude")) {
      const v = tool("claude", ["plugin", "validate", join(out, "claude")])
      check("claude plugin validate passes on the built plugin", v.status === 0 && v.stdout.includes("Validation passed"), v.stdout + v.stderr)
    }
    if (has("agy")) {
      const v = tool("agy", ["plugin", "validate", "--strict", join(out, "agy")])
      check("agy plugin validate --strict passes on the built plugin", v.status === 0, v.stdout + v.stderr)
    }
    if (has("codex")) {
      run(["install", "codex"])
      const v = tool("codex", ["mcp", "get", "hartlib"])
      check(
        "codex reads the installed MCP entry",
        v.status === 0 && v.stdout.includes("streamable_http") && v.stdout.includes("http_headers_helper"),
        v.stdout + v.stderr,
      )
      run(["uninstall", "codex"])
    }
  }
}
