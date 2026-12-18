// What goes into config files: lanes, ways to authenticate, files that must not be overwritten, opencode's two forms.

import { spawnSync } from "node:child_process"
import { lstatSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"
import { check, data, H, LIBRARY, list, PROJECT, put, REPO, run, SEED, same, snapshot, text } from "./support.mjs"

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
    "--auth auto restores the defaults",
    run(["install", "all", "--auth", "auto"]).code === 0 &&
      run(["install", "codex", "--lane", "codex"]).code === 0 &&
      text(H(".codex", "config.toml")).includes('--lane codex"') &&
      !("headers" in data(H(".cursor", "mcp.json")).mcpServers.hartlib),
  )
}

// ---------- installing again to bring the handbook up to date ----------
export function keptChoices() {
  const elsewhere = "https://library.elsewhere.test/mcp"
  const unnamed = { HARTLIB_URL: "" }
  const cursor = H(".cursor", "mcp.json")
  const codex = H(".codex", "config.toml")
  run(["install", "cursor", "--auth", "inline", "--url", elsewhere])
  run(["install", "codex", "--lane", "codex-2", "--url", elsewhere, "--no-allow"])
  const before = snapshot(H())
  const again = run(["install", "all"], unnamed)
  check("installing again keeps each harness's address, lane, key and approval", again.code === 0 && same(snapshot(H()), before), again.out)
  check(
    "so an agent is not sent to another library",
    data(cursor).mcpServers.hartlib.url === elsewhere &&
      text(codex).includes(elsewhere) &&
      text(codex).includes("--lane codex-2") &&
      !text(codex).includes("default_tools"),
  )
  const asked = run(["doctor", "cursor"], unnamed)
  check("doctor asks the library the harness uses", asked.out.includes(`server: ${elsewhere}`), asked.out)
  const lost = run(["install", "cursor", "--project", PROJECT], unnamed)
  check(
    "a first install says that it needs the library's address",
    lost.code !== 0 && lost.out.includes("say where your library is") && list(PROJECT).length === 0,
    lost.out,
  )
  run(["uninstall", "codex"])
  run(["install", "all", "--auth", "auto"], { HARTLIB_URL: LIBRARY })

  const agents = H(".codex", "AGENTS.md")
  const whole = text(agents)
  const mine = whole.replace(/(>>> hartlib >>> -->\n)[\s\S]*(\n<!-- <<<)/, "$1For library work, call brief first.$2")
  put(agents, mine)
  const kept = run(["install", "codex"])
  check(
    "a rule put in the user's own words is kept, and said to be",
    kept.code === 0 && text(agents) === mine && kept.out.includes("in your own words"),
    kept.out,
  )
  put(agents, whole.replace("the following applies", "this applied"))
  check("an older wording of ours is brought up to date", run(["install", "codex"]).code === 0 && text(agents) === whole)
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

  // Another tool may have added its own hook after ours. Moving ours would change what Codex was told to trust.
  const hooks = H(".codex", "hooks.json")
  const held = data(hooks)
  held.hooks.SessionStart.push({ hooks: [{ type: "command", command: "echo later" }] })
  put(hooks, held)
  check("our hook keeps its place among others", run(["install", "codex"]).code === 0 && same(data(hooks), held))
  held.hooks.SessionStart.pop()
  put(hooks, held)

  const own = H(".claude", "skills", "hartlib", "skills", "hartlib-mine")
  put(join(own, "SKILL.md"), "Mine.")
  put(H(".claude", "skills", "hartlib", "commands", "gone.md"), "Dropped from the handbook.")
  const o = run(["install", "claude"])
  check(
    "a skill of the user's own among ours is kept, and what we no longer ship is not",
    text(join(own, "SKILL.md")) === "Mine." && !list(H(".claude", "skills", "hartlib", "commands")).includes("gone.md") && o.out.includes("hartlib-mine"),
    o.out,
  )
  const away = run(["uninstall", "claude"])
  check(
    "and outlives an uninstall",
    away.code === 0 && text(join(own, "SKILL.md")) === "Mine." && same(list(H(".claude", "skills", "hartlib")), ["skills"]) && away.out.includes("kept"),
    away.out,
  )
  rmSync(own, { recursive: true })
  run(["install", "claude"])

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
