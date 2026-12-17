#!/usr/bin/env node
// Session-start hook: tells the agent that the library is connected and how many notices wait for its lane.
//   --harness claude|codex|cursor|agy   picks the output form the harness reads
//   --lane NAME                         the lane this harness connects as
// Nothing here can fail a session: a missing key or an unreachable server leaves the plain reminder.
import { flag, reminder, waiting } from "./hartlib-lib.mjs"

const harness = flag("--harness") ?? "claude"
const lane = flag("--lane") ?? harness
const text = reminder(lane, await waiting(lane))

const out =
  harness === "cursor"
    ? JSON.stringify({ additional_context: text })
    : harness === "agy"
      ? JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: text } }] })
      : text
process.stdout.write(`${out}\n`)
