#!/usr/bin/env node
// Installs the Hartlib packages in plugins/ into six agent harnesses. Node 22+, no dependencies.
//
//   hartlib.mjs install   <harness|all> [--project DIR | --global] [--lane NAME] [--auth MODE] [--dry-run]
//   hartlib.mjs uninstall <harness|all> [--project DIR | --global] [--dry-run]
//   hartlib.mjs doctor    [harness] [--project DIR]
//   hartlib.mjs build     <harness|all> --out DIR
//
// Every harness is described by plan() in lib/plan.mjs: a list of operations of four kinds.
//   tree   a directory that is entirely ours (replaced on install, removed on uninstall)
//   file   one file that is ours, recognisable by its hartlib name
//   json   our entries merged into a JSON file that holds other things
//   block  a fenced block in a text file that holds other things (TOML or Markdown)
// install applies the list, uninstall reverses it, --dry-run prints it. A file that holds other things is backed up
// before it changes.

import { realpathSync } from "node:fs"
import { homedir } from "node:os"
import { fileURLToPath } from "node:url"
import { ENDPOINT, HARNESSES, LANE, Refusal } from "./lib/base.mjs"
import { build, install, uninstall } from "./lib/commands.mjs"
import { doctor } from "./lib/doctor.mjs"

export { HARNESSES }

const USAGE = `Usage:
  node installer/hartlib.mjs install   <harness|all> [--project DIR | --global] [--lane NAME] [--auth MODE] [--dry-run]
  node installer/hartlib.mjs uninstall <harness|all> [--project DIR | --global] [--dry-run]
  node installer/hartlib.mjs doctor    [harness] [--project DIR]
  node installer/hartlib.mjs build     <harness|all> --out DIR

Harnesses: ${HARNESSES.join(", ")}
  --project DIR    install into one project instead of the home directory (--global, the default)
  --lane NAME      the lane this harness connects as (default: ${Object.entries(LANE)
    .map(([h, l]) => (h === l ? h : `${h}=${l}`))
    .join(", ")})
  --auth MODE      helper (a command reads the key from HARTLIB_KEY or ~/.config/hartlib/keys.json when the harness connects),
                   env (the config names HARTLIB_KEY), oauth (no header), inline (the key is written into the config).
                   Default: helper where the harness can run one (claude, codex, pi), oauth elsewhere; auto returns to it.
  --no-allow       do not pre-approve the library's own tools
  --url URL        your library's MCP endpoint, such as ${ENDPOINT} (or set HARTLIB_URL)
  --dry-run        print what would change and change nothing

Installing again brings the handbook up to date and keeps the address, lane and way to authenticate each harness has,
unless you name another. A Hartlib section of AGENTS.md that you have put in your own words is left as it is.`

function parse(argv) {
  const o = { positional: [], allow: true }
  const value = { "--project": "project", "--lane": "lane", "--auth": "auth", "--url": "url", "--out": "out" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a in value) {
      if (argv[i + 1] === undefined) throw new Refusal(`${a} needs a value`)
      o[value[a]] = argv[++i]
    } else if (a === "--global") o.global = true
    else if (a === "--dry-run") o.dryRun = true
    else if (a === "--no-allow") o.allow = false
    else if (a === "--help" || a === "-h") o.help = true
    else if (a.startsWith("--")) throw new Refusal(`unknown option ${a}`)
    else o.positional.push(a)
  }
  return o
}

export async function main(argv, env = process.env, log = console.log) {
  const o = parse(argv)
  const [cmd, target] = o.positional
  if (o.help || !cmd) {
    log(USAGE)
    return 0
  }
  if (o.global && o.project) throw new Refusal("--global and --project exclude each other")
  Object.assign(o, { env, home: env.HOME || homedir(), url: o.url ?? (env.HARTLIB_URL || undefined) })
  const list = target === "all" || (cmd === "doctor" && !target) ? HARNESSES : [target]
  if (!list.every((h) => HARNESSES.includes(h))) throw new Refusal(`'${target ?? ""}' is not a harness; choose one of ${HARNESSES.join(", ")}, or all`)

  if (cmd === "doctor") return (await doctor(list, o, log)) ? 0 : 1
  if (cmd === "build") {
    if (!o.out) throw new Refusal("build needs --out DIR")
    build(list, o, log)
    return 0
  }
  if (cmd !== "install" && cmd !== "uninstall") throw new Refusal(`unknown command '${cmd}'`)
  if (o.lane && list.length > 1) throw new Refusal("--lane names one lane, so it goes with one harness, not with all")
  let failed = 0
  for (const h of list) {
    try {
      ;(cmd === "install" ? install : uninstall)(h, o, log)
    } catch (e) {
      if (!(e instanceof Refusal)) throw e
      failed++
      log(`${h}: refused: ${e.message}`)
    }
  }
  return failed ? 1 : 0
}

// Node resolves links in import.meta.url and not in argv, so a checkout reached through a link needs the same done here.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(e instanceof Refusal ? `hartlib: ${e.message}` : e)
      process.exit(e instanceof Refusal ? 2 : 1)
    },
  )
}
