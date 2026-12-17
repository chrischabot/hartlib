// Installing into one project and removing it again, with the home directory left alone.

import { existsSync } from "node:fs"
import { CLOSED, check, data, HOME, list, P, PROJECT, PROMPTS, put, run, SKILLS, STANCE, same, skillsMatchHandbook, snapshot, text } from "./support.mjs"

// ---------- install into a project ----------
export function projectInstall() {
  const homeBefore = snapshot(HOME)
  put(P("AGENTS.md"), "# Project rules\n")
  const r = run(["install", "all", "--project", PROJECT])
  check("project install exits 0", r.code === 0, r.out)
  check("project install does not touch the home directory", same(snapshot(HOME), homeBefore))
  check(
    "project: every handbook skill is installed",
    skillsMatchHandbook(P(".agents", "skills"), SKILLS) && skillsMatchHandbook(P(".claude", "skills", "hartlib", "skills"), SKILLS),
  )
  check(
    "project claude: plugin and local settings",
    existsSync(P(".claude", "skills", "hartlib", ".claude-plugin", "plugin.json")) &&
      data(P(".claude", "settings.local.json")).permissions.allow.includes("mcp__plugin_hartlib_hartlib"),
  )
  check(
    "project codex: config, hooks, agents, rule",
    text(P(".codex", "config.toml")).includes("[mcp_servers.hartlib]") &&
      existsSync(P(".codex", "hooks.json")) &&
      list(P(".codex", "agents")).length === 2 &&
      text(P("AGENTS.md")).startsWith("# Project rules") &&
      text(P("AGENTS.md")).includes(STANCE),
  )
  check(
    "project agy: plugin without its own copy of the skills",
    existsSync(P(".agents", "plugins", "hartlib", "plugin.json")) && !existsSync(P(".agents", "plugins", "hartlib", "skills")),
  )
  check(
    "project cursor: rule, agents, hook, MCP entry",
    existsSync(P(".cursor", "rules", "hartlib.mdc")) &&
      list(P(".cursor", "agents")).length === 2 &&
      data(P(".cursor", "hooks.json")).version === 1 &&
      data(P(".cursor", "hooks.json")).hooks.sessionStart[0].command.startsWith("node .cursor/hartlib/scripts/hartlib-hook.mjs") &&
      Boolean(data(P(".cursor", "mcp.json")).mcpServers.hartlib),
  )
  check(
    "project pi: package and MCP entry",
    same(data(P(".pi", "settings.json")).packages, ["./hartlib"]) &&
      existsSync(P(".pi", "hartlib", "extensions", "hartlib.ts")) &&
      Boolean(data(P(".pi", "mcp.json")).mcpServers.hartlib),
  )
  check(
    "project opencode: commands, agents, config",
    list(P(".opencode", "commands")).length === PROMPTS.length &&
      list(P(".opencode", "agents")).length === 2 &&
      data(P("opencode.json")).instructions.includes(".opencode/hartlib/rule.md") &&
      data(P("opencode.json")).mcp.hartlib.type === "remote",
  )

  const before = snapshot(PROJECT)
  check("second project install changes nothing", run(["install", "all", "--project", PROJECT]).code === 0 && same(snapshot(PROJECT), before))
  const d = run(["doctor", "--project", PROJECT, "--url", CLOSED])
  check("doctor sees the project install", d.code === 0 && (d.out.match(/installed \(project\)/g) ?? []).length === 6, d.out)

  const u = run(["uninstall", "all", "--project", PROJECT])
  check(
    "project uninstall leaves only what was there",
    u.code === 0 &&
      same(
        Object.keys(snapshot(PROJECT)).filter((f) => !f.includes(".hartlib-bak-")),
        ["/AGENTS.md"],
      ) &&
      text(P("AGENTS.md")).trim() === "# Project rules",
    JSON.stringify(Object.keys(snapshot(PROJECT))),
  )
  check("project uninstall does not touch the home directory", same(snapshot(HOME), homeBefore))
}
