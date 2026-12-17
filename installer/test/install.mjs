// Installing into the home directory: the dry run, and what each harness has afterwards.

import { existsSync, symlinkSync } from "node:fs"
import { join } from "node:path"
import { check, data, H, HOME, list, node, PROMPTS, REPO, ROOT, run, STANCE, same, seeded, skillsMatchHandbook, snapshot, text } from "./support.mjs"

// ---------- dry run ----------
export function dryRun() {
  const r = run(["install", "all", "--dry-run"])
  check("dry run exits 0", r.code === 0, r.out)
  check("dry run says what it would create", r.out.includes("would create") && r.out.includes("would update"), r.out)
  check("dry run changes nothing", same(snapshot(HOME), seeded))

  const link = join(ROOT, "checkout")
  symlinkSync(REPO, link)
  const linked = node(join(link, "installer", "hartlib.mjs"), ["--help"])
  check("the installer runs through a symbolic link", linked.stdout.includes("Usage:"), linked.stdout + linked.stderr)
}

// ---------- install into the home directory ----------
export function installHome() {
  const r = run(["install", "all"])
  check("install all exits 0", r.code === 0, r.out)

  // Claude Code: one plugin directory under ~/.claude/skills
  const c = H(".claude", "skills", "hartlib")
  check("claude: manifest", data(join(c, ".claude-plugin", "plugin.json")).name === "hartlib")
  check("claude: MCP entry with the header helper", data(join(c, ".mcp.json")).mcpServers.hartlib.headersHelper.includes('hartlib-headers.mjs" --lane claude'))
  check("claude: skills are the handbook's", skillsMatchHandbook(join(c, "skills")))
  check("claude: a skill's references came along", existsSync(join(c, "skills", "hartlib-research", "references", "filing.md")))
  check(
    "claude: commands",
    same(
      list(join(c, "commands")),
      PROMPTS.map((n) => `${n}.md`),
    ),
  )
  check(
    "claude: a command takes its argument",
    text(join(c, "commands", "research.md")).includes("$ARGUMENTS") && !text(join(c, "commands", "research.md")).includes("{question}"),
  )
  check("claude: agents", same(list(join(c, "agents")), ["hartlib-researcher.md", "hartlib-reviewer.md"]))
  check("claude: hook", JSON.stringify(data(join(c, "hooks", "hooks.json"))).includes("hartlib-hook.mjs"))
  const cs = data(H(".claude", "settings.json"))
  check("claude: settings keep what was there", cs.model === "opus" && cs.permissions.allow.includes("Bash(ls:*)"))
  check("claude: the library's tools are allowed", cs.permissions.allow.includes("mcp__plugin_hartlib_hartlib"))
  check(
    "claude: settings were backed up",
    list(H(".claude")).some((n) => n.startsWith("settings.json.hartlib-bak-")),
  )

  // Codex: config files in ~/.codex, skills in ~/.agents/skills
  const toml = text(H(".codex", "config.toml"))
  check("codex: config keeps what was there", toml.startsWith('model = "gpt"') && toml.includes("[mcp_servers.other]"))
  check(
    "codex: MCP entry",
    toml.includes("[mcp_servers.hartlib]") &&
      toml.includes('url = "https://hartlib.example.com/mcp"') &&
      toml.includes("http_headers_helper") &&
      toml.includes("--lane codex"),
  )
  const ch = JSON.stringify(data(H(".codex", "hooks.json")))
  check("codex: hooks keep what was there and gain ours", ch.includes("echo mine") && ch.includes("hartlib-hook.mjs"))
  check(
    "codex: AGENTS.md keeps what was there and gains the rule",
    text(H(".codex", "AGENTS.md")).startsWith("# Mine\n\nKeep this.") && text(H(".codex", "AGENTS.md")).includes(STANCE),
  )
  check(
    "codex: agents",
    same(list(H(".codex", "agents")), ["hartlib-researcher.toml", "hartlib-reviewer.toml"]) &&
      text(H(".codex", "agents", "hartlib-reviewer.toml")).includes('developer_instructions = "'),
  )
  check(
    "codex: prompts",
    same(
      list(H(".codex", "prompts")),
      PROMPTS.map((n) => `hartlib-${n}.md`),
    ),
  )
  check("shared skills are the handbook's", skillsMatchHandbook(H(".agents", "skills")))
  check("shared skills carry the Codex metadata", existsSync(H(".agents", "skills", "hartlib-research", "agents", "openai.yaml")))

  // Antigravity: one plugin directory
  const a = H(".gemini", "config", "plugins", "hartlib")
  check("agy: manifest", data(join(a, "plugin.json")).name === "hartlib")
  check("agy: MCP entry signs in with OAuth", same(data(join(a, "mcp_config.json")).mcpServers.hartlib, { serverUrl: "https://hartlib.example.com/mcp" }))
  check("agy: hook names the gemini lane", JSON.stringify(data(join(a, "hooks.json"))).includes("--harness agy --lane gemini"))
  check(
    "agy: rule, agents, automations, skills",
    text(join(a, "rules", "AGENTS.md")).includes(STANCE) &&
      list(join(a, "agents")).length === 2 &&
      list(join(a, "sidecars")).length === 3 &&
      skillsMatchHandbook(join(a, "skills")),
  )
  check("agy: the library's tools are allowed", data(H(".gemini", "antigravity-cli", "settings.json")).permissions.allow.includes("mcp(hartlib_hartlib/*)"))

  // Cursor: a local plugin, and the MCP entry in ~/.cursor/mcp.json
  const u = H(".cursor", "plugins", "local", "hartlib")
  check(
    "cursor: plugin",
    data(join(u, ".cursor-plugin", "plugin.json")).name === "hartlib" && text(join(u, "rules", "hartlib.mdc")).includes("alwaysApply: true"),
  )
  check(
    "cursor: commands, agents, hook",
    list(join(u, "commands")).length === PROMPTS.length &&
      list(join(u, "agents")).length === 2 &&
      JSON.stringify(data(join(u, "hooks", "hooks.json"))).includes("--lane cursor"),
  )
  check("cursor: the plugin leaves skills to ~/.agents/skills", !existsSync(join(u, "skills")))
  const um = data(H(".cursor", "mcp.json")).mcpServers
  check("cursor: MCP entry beside what was there", um.other.url === "https://example.com/mcp" && same(um.hartlib, { url: "https://hartlib.example.com/mcp" }))
  check("cursor: the library's tools are allowed", data(H(".cursor", "cli-config.json")).permissions.allow.includes("Mcp(hartlib:*)"))

  // Pi: a package, named in settings.json
  const p = H(".pi", "agent", "hartlib")
  check("pi: package", same(data(join(p, "package.json")).pi, { extensions: ["./extensions/hartlib.ts"], prompts: ["./prompts/*.md"] }))
  check(
    "pi: prompt templates",
    same(
      list(join(p, "prompts")),
      PROMPTS.map((n) => `hartlib-${n}.md`),
    ),
  )
  const ps = data(H(".pi", "agent", "settings.json"))
  check("pi: settings keep what was there and name the package", ps.theme === "dark" && ps.packages.length === 2 && ps.packages.includes("./hartlib"))
  const pm = data(H(".pi", "agent", "mcp.json")).mcpServers
  check(
    "pi: MCP entry reads the key with a command",
    pm.other.command === "other" &&
      pm.hartlib.headers.Authorization.startsWith("!node ") &&
      pm.hartlib.headers.Authorization.endsWith("--lane pi --format bearer"),
  )

  // opencode: files in ~/.config/opencode
  const o = H(".config", "opencode")
  check(
    "opencode: commands and agents",
    same(
      list(join(o, "commands")),
      PROMPTS.map((n) => `hartlib-${n}.md`),
    ) && text(join(o, "agents", "hartlib-researcher.md")).includes("mode: subagent"),
  )
  const oc = data(join(o, "opencode.json"))
  check("opencode: config keeps what was there", oc.mcp.other.type === "local" && oc.instructions.includes("mine.md"))
  check(
    "opencode: MCP entry and rule",
    same(oc.mcp.hartlib, { type: "remote", url: "https://hartlib.example.com/mcp", enabled: true }) &&
      oc.instructions.includes(join(o, "hartlib", "rule.md")) &&
      text(join(o, "hartlib", "rule.md")).includes(STANCE),
  )

  const left = Object.keys(snapshot(HOME)).filter((f) => !f.includes("/skills/hartlib-") && text(join(HOME, f)).includes("{{"))
  check("no placeholder is left in an installed file", left.length === 0, left)
}
