// The commands that write: install, uninstall and build.

import { existsSync, rmSync } from "node:fs"
import { join, resolve } from "node:path"
import { AUTH, Refusal, SHARE_SKILLS } from "./base.mjs"
import { context, keysFile, tidy } from "./context.mjs"
import { apply, exists, part, remove, write } from "./files.mjs"
import { packageTree } from "./package.mjs"
import { plan } from "./plan.mjs"
import { json } from "./render.mjs"

export function install(h, o, log) {
  const ctx = context(h, o)
  if (!AUTH[h].includes(ctx.auth)) throw new Refusal(`${h} cannot use --auth ${ctx.auth}; it takes ${AUTH[h].join(", ")}`)
  if (ctx.auth === "inline" && ctx.scope === "project") throw new Refusal("--auth inline writes the key into the config, so it is allowed only with --global")
  if (ctx.auth === "inline" && !ctx.key) throw new Refusal(`--auth inline needs a key for lane '${ctx.lane}' in HARTLIB_KEY or ${keysFile(ctx)}`)
  if (!ctx.named) throw new Refusal(`say where your library is: --url https://your-library.example.com/mcp, or set HARTLIB_URL`)
  const { ops, notes } = plan(ctx)
  const lines = ops.flatMap((op) => apply(op, ctx) ?? [])
  log(`${h} (${ctx.scope}, lane ${ctx.lane}, auth ${ctx.auth}): ${lines.length ? "" : "nothing to change"}`)
  for (const l of lines) log(tidy(ctx, `  ${ctx.dryRun && !l.startsWith("kept") ? "would " : ""}${l}`))
  if (!ctx.key && ctx.auth !== "oauth") log(tidy(ctx, `  note: no key for lane '${ctx.lane}' yet; put one in ${keysFile(ctx)} or set HARTLIB_KEY`))
  if (ctx.key && ctx.auth === "oauth" && AUTH[h].length > 1 && AUTH[h][0] === "oauth")
    log(
      `  note: ${h} cannot read keys.json; it signs in with OAuth. To send the '${ctx.lane}' key instead: --auth ${AUTH[h].filter((a) => a !== "oauth").join(" or --auth ")}`,
    )
  for (const n of notes) log(`  note: ${n}`)
}

export const installed = (h, o) => existsSync(join(plan(context(h, o)).home, "hartlib.json"))

export function uninstall(h, o, log) {
  const ctx = context(h, { ...o, auth: "oauth" })
  const { ops } = plan(ctx)
  const sharers = ctx.scope === "project" ? [...SHARE_SKILLS, "agy"] : SHARE_SKILLS
  const keepShared = sharers.some((other) => other !== h && installed(other, o))
  const lines = ops.flatMap((op) => remove(op, ctx, keepShared) ?? [])
  log(`${h} (${ctx.scope}): ${lines.length ? "" : "nothing installed"}`)
  for (const l of lines) log(tidy(ctx, `  ${ctx.dryRun && !l.startsWith("kept") ? "would " : ""}${l}`))
  if (keepShared && ops.some((op) => op.shared && exists(op.path)))
    log("  note: the skills in .agents/skills stay, because another installed harness reads them")
}

/** Assembles each package, whole, into <out>/<harness>/, with the marketplace files Claude Code and Codex read. */
export function build(list, o, log) {
  const out = resolve(o.out)
  for (const h of list) {
    const ctx = context(h, { ...o, auth: "oauth", whole: true })
    const files = packageTree(h, ctx, { skills: true, whole: true })
    rmSync(join(out, h), { recursive: true, force: true })
    for (const [rel, v] of files) write(join(out, h, rel), part(v).content)
    log(`${h}: ${join(out, h)}/ (${files.size} files)`)
  }
  const description = "The Hartlib research library for agents."
  if (list.includes("claude"))
    write(
      join(out, ".claude-plugin", "marketplace.json"),
      json({
        name: "hartlib",
        description,
        owner: { name: "Chris Chabot" },
        plugins: [{ name: "hartlib", source: "./claude", description }],
      }),
    )
  if (list.includes("codex"))
    write(
      join(out, ".agents", "plugins", "marketplace.json"),
      json({
        name: "hartlib",
        interface: { displayName: "Hartlib" },
        plugins: [
          {
            name: "hartlib",
            source: { source: "local", path: "./codex" },
            policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
            category: "Research",
          },
        ],
      }),
    )
}
