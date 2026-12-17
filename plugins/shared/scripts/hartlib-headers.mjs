#!/usr/bin/env node
// Prints the Authorization header for a lane, for harnesses that take MCP headers from a command.
//   --lane NAME        the lane whose key to send
//   --format json      {"Authorization":"Bearer <key>"} (Claude Code headersHelper, Codex http_headers_helper)
//   --format bearer    Bearer <key>                     (Pi "!command" header values)
// With no key it prints {} (or nothing), which leaves the harness free to sign in with OAuth.
import { flag, laneKey } from "./hartlib-lib.mjs"

const found = laneKey(flag("--lane") ?? "")
if (flag("--format") === "bearer") process.stdout.write(found ? `Bearer ${found.key}\n` : "")
else process.stdout.write(`${JSON.stringify(found ? { Authorization: `Bearer ${found.key}` } : {})}\n`)
