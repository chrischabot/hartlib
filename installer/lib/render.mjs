// Writes the handbook's prompts, agents, rule and schedules in the form each harness reads.

import { fill, ruleText, schedules } from "./sources.mjs"

export const json = (v) => `${JSON.stringify(v, null, 2)}\n`
export const quoted = (s) => JSON.stringify(s) // valid as a YAML and as a TOML basic string
export const shell = (s) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`)

/** One handbook prompt as a slash command. Cursor has no argument placeholder, so the sentence refers to it. */
export function command(p, style) {
  const head = ["---"]
  if (style === "cursor") head.push(`name: hartlib-${p.name}`)
  head.push(`description: ${quoted(p.description)}`)
  if (p.argument && (style === "claude" || style === "pi" || style === "codex")) head.push(`argument-hint: ${quoted(`<${p.argument}>`)}`)
  head.push("---", "")
  return head.join("\n") + fill(p, style === "cursor" ? `the ${p.argument} given with this command` : "$ARGUMENTS")
}

export const codexAgent = (a) => `name = ${quoted(a.name)}\ndescription = ${quoted(a.description)}\ndeveloper_instructions = ${quoted(a.body)}\n`
export const opencodeAgent = (a) => `---\ndescription: ${quoted(a.description)}\nmode: subagent\n---\n\n${a.body}`
export const cursorRule = () => `---\ndescription: When and how to use the Hartlib research library\nalwaysApply: true\n---\n\n${ruleText()}`

const HEADLESS = { claude: "claude -p", codex: "codex exec", agy: "agy -p", cursor: "cursor-agent -p", pi: "pi -p", opencode: "opencode run" }
const SCHEDULER = {
  claude:
    "In a session, `/schedule` creates a cloud scheduled task from a prompt and a cron expression, and `/loop` repeats a prompt while the session stays open.",
  codex:
    "In the ChatGPT desktop app, ask Codex to create a scheduled task with the prompt and the schedule. Its file format is not documented, so nothing is installed for it.",
  agy: "The plugin carries each of these as an automation under `sidecars/`. They stay off until you turn them on in the Automations tab of the Antigravity App. Inside a conversation, `/schedule` sets a timer that lasts as long as the conversation.",
  cursor: "Cloud Agents automations take a scheduled trigger, and are created in the dashboard. There is no file to install.",
  pi: "Pi has no scheduler. Run it from cron or launchd.",
  opencode: "opencode 1.x has no scheduler. Run it from cron or launchd.",
}

export function schedulesDoc(h) {
  const out = [
    "# Schedules",
    "",
    `Three jobs keep a lane useful when nobody is at the keyboard. ${SCHEDULER[h]}`,
    "",
    "From cron or launchd, the same prompts run headless:",
    "",
    "```",
    ...schedules().map((s) => `${s.cron}  ${HEADLESS[h]} ${shell(s.prompt)}`),
    "```",
    "",
  ]
  for (const s of schedules()) out.push(`## ${s.name} (${s.when})`, "", s.prompt, "")
  return out.join("\n")
}

export const sidecar = (s) =>
  json({
    display_name: s.name,
    description: `${s.name.replace("Hartlib: ", "Hartlib ")}, ${s.when}.`,
    builtin: "schedule",
    args: [s.cron, "agentapi", "new-conversation", "--", s.prompt],
  })
