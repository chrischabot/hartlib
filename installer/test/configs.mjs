// What goes into config files: lanes, ways to authenticate, files that must not be overwritten, opencode's two forms.

import { spawnSync } from "node:child_process"
import { lstatSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"
import { check, data, H, list, PROJECT, put, REPO, run, SEED, same, text } from "./support.mjs"

// ---------- lanes and ways to authenticate ----------
export function lanesAndAuth() {
  check(
    "--lane is written into the config",
    run(["install", "codex", "--lane", "codex-2"]).code === 0 &&
      text(H(".codex", "config.toml")).includes("--lane codex-2") &&
      data(H(".codex", "hartlib", "hartlib.json")).lane === "codex-2",
  )
  check("--lane with all is refused", run(["install", "all", "--lane", "x"]).code !== 0)
  check(
    "codex --auth env",
    run(["install", "codex", "--auth", "env"]).code === 0 &&
      text(H(".codex", "config.toml")).includes('bearer_token_env_var = "HARTLIB_KEY"') &&
      !text(H(".codex", "config.toml")).includes("http_headers_helper"),
  )
  check(
    "claude --auth oauth has no helper",
    run(["install", "claude", "--auth", "oauth"]).code === 0 && !("headersHelper" in data(H(".claude", "skills", "hartlib", ".mcp.json")).mcpServers.hartlib),
  )
  check(
    "cursor --auth env",
    run(["install", "cursor", "--auth", "env"]).code === 0 &&
      data(H(".cursor", "mcp.json")).mcpServers.hartlib.headers.Authorization === "Bearer ${env:HARTLIB_KEY}",
  )
  check(
    "opencode --auth env",
    run(["install", "opencode", "--auth", "env"]).code === 0 && data(H(".config", "opencode", "opencode.json")).mcp.hartlib.oauth === false,
  )
  const inline = run(["install", "agy", "--auth", "inline"])
  const cfg = H(".gemini", "config", "plugins", "hartlib", "mcp_config.json")
  check(
    "agy --auth inline writes the lane's key, readable by the owner only",
    inline.code === 0 && data(cfg).mcpServers.hartlib.headers.Authorization === "Bearer k-gemini" && (statSync(cfg).mode & 0o777) === 0o600,
    inline.out,
  )
  check("a mode the harness lacks is refused", run(["install", "claude", "--auth", "env"]).code !== 0 && run(["install", "agy", "--auth", "helper"]).code !== 0)
  check("--auth inline is refused in a project", run(["install", "cursor", "--auth", "inline", "--project", PROJECT]).code !== 0 && list(PROJECT).length === 0)
  check(
    "install all restores the defaults",
    run(["install", "all"]).code === 0 &&
      text(H(".codex", "config.toml")).includes('--lane codex"') &&
      !("headers" in data(H(".cursor", "mcp.json")).mcpServers.hartlib),
  )
}

// ---------- files it must not overwrite ----------
export function keptFiles() {
  const pi = H(".pi", "agent", "mcp.json")
  const good = text(pi)
  put(pi, '{ // a comment makes this JSONC\n  "mcpServers": {}\n}\n')
  const r = run(["install", "pi"])
  check(
    "a config that is not plain JSON is refused and left alone",
    r.code !== 0 && r.out.includes("not plain JSON") && text(pi).includes("// a comment"),
    r.out,
  )
  put(pi, good)

  const toml = H(".codex", "config.toml")
  const whole = text(toml)
  put(toml, '[mcp_servers.hartlib]\nurl = "https://somewhere.else/mcp"\n')
  const c = run(["install", "codex"])
  check("a hartlib server the installer did not write is refused", c.code !== 0 && text(toml).includes("somewhere.else"), c.out)
  put(toml, whole)

  // The handbook says to link skills by hand until the server serves them; such a link must stay a link.
  const linked = H(".agents", "skills", "hartlib-keeping")
  rmSync(linked, { recursive: true })
  spawnSync("ln", ["-s", join(REPO, "handbook", "skills", "hartlib-keeping"), linked])
  const l = run(["install", "codex"])
  check("a skill linked by hand is left as a link", l.code === 0 && lstatSync(linked).isSymbolicLink() && l.out.includes("a link, left as it is"), l.out)
  rmSync(linked)
  check("install all puts everything back", run(["install", "all"]).code === 0 && !lstatSync(linked).isSymbolicLink())
}

// ---------- opencode's two config forms ----------
export function opencodeForms() {
  const cfg = H(".config", "opencode", "opencode.json")
  const v2 = { mcp: { servers: { other: { type: "local", command: ["other"] } } } }
  put(cfg, v2)
  check(
    "opencode 2 config: the entry goes under mcp.servers, without `enabled`",
    run(["install", "opencode"]).code === 0 && same(data(cfg).mcp.servers.hartlib, { type: "remote", url: "https://hartlib.example.com/mcp" }),
  )
  check("opencode 2 config: uninstall gives it back", run(["uninstall", "opencode"]).code === 0 && same(data(cfg), v2))
  put(cfg, SEED[cfg])
}
