// The scripts an install puts in place, run as a harness runs them, with a stand-in for the server.

import { spawn, spawnSync } from "node:child_process"
import { createServer } from "node:http"
import { join } from "node:path"
import { CLI, CLOSED, check, env, H, node } from "./support.mjs"

// ---------- the installed scripts ----------
export async function installedScripts() {
  const dir = H(".codex", "hartlib", "scripts")
  const headers = (args, extra) => node(join(dir, "hartlib-headers.mjs"), args, extra).stdout.trim()
  check("header helper reads keys.json", headers(["--lane", "codex"]) === '{"Authorization":"Bearer k-codex"}')
  check("header helper prefers HARTLIB_KEY", headers(["--lane", "codex"], { HARTLIB_KEY: "from-env" }) === '{"Authorization":"Bearer from-env"}')
  check("header helper prints {} for a lane without a key", headers(["--lane", "nobody"]) === "{}")
  check("header helper prints the bare value for Pi", headers(["--lane", "pi", "--format", "bearer"]) === "Bearer k-pi")

  const hook = (harness, url) => node(join(dir, "hartlib-hook.mjs"), ["--harness", harness, "--lane", "codex"], { HARTLIB_URL: url }).stdout
  check("hook: plain text for Claude Code and Codex", hook("codex", CLOSED).includes("call its `brief` tool") && !hook("codex", CLOSED).includes("notice"))
  check("hook: Cursor form", JSON.parse(hook("cursor", CLOSED)).additional_context.includes("lane: codex"))
  check("hook: Antigravity form", JSON.parse(hook("agy", CLOSED)).injectSteps[0].systemMessage.systemMessage.includes("lane: codex"))

  // A stand-in for the server: it knows one key, and has two notices for it.
  const server = createServer((req, res) => {
    const ok = req.headers.authorization === "Bearer k-codex" || req.headers.authorization === "Bearer k-claude"
    res.writeHead(ok ? 200 : 401, { "content-type": "application/json" })
    res.end(req.url === "/notices" ? '{"count":2}' : '{"jsonrpc":"2.0","id":1,"result":{}}')
  })
  await new Promise((done) => server.listen(0, "127.0.0.1", done))
  const live = `http://127.0.0.1:${server.address().port}/mcp`
  // spawnSync would block this process, and with it the stand-in server, so these two run asynchronously.
  const runAsync = (file, args, extra) =>
    new Promise((done) => {
      let out = ""
      const c = spawn(process.execPath, [file, ...args], { env: env(extra) })
      c.stdout.on("data", (d) => (out += d))
      c.stderr.on("data", (d) => (out += d))
      c.on("close", (code) => done({ code, out }))
    })
  const told = await runAsync(join(dir, "hartlib-hook.mjs"), ["--harness", "codex", "--lane", "codex"], { HARTLIB_URL: live })
  check("hook: says how many notices wait", told.out.includes("2 notices are waiting for this lane"), told.out)

  const d = await runAsync(CLI, ["doctor", "--url", live])
  check("doctor with a server: exits 0", d.code === 0, d.out)
  check("doctor with a server: it answers and asks for credentials", d.out.includes("answers and asks for credentials"), d.out)
  check(
    "doctor with a server: a known key is accepted, an unknown one refused",
    /claude:[\s\S]*?the server accepts it/.test(d.out) && /pi:[\s\S]*?the server refuses it/.test(d.out),
    d.out,
  )
  server.close()

  // The Pi extension is TypeScript that Pi loads itself. Node strips the types, so its handlers can be run here.
  const ext = `
    const mod = await import(${JSON.stringify(H(".pi", "agent", "hartlib", "extensions", "hartlib.ts"))})
    const on = {}
    mod.default({ on: (name, f) => (on[name] = f) })
    await on.session_start({ reason: "startup" })
    const first = await on.before_agent_start({ messageType: "user" })
    const second = await on.before_agent_start({ messageType: "user" })
    await on.session_start({ reason: "resume" })
    const resumed = await on.before_agent_start({ messageType: "user" })
    console.log(JSON.stringify({ first, second: second ?? null, resumed: resumed ?? null }))`
  let e = spawnSync(process.execPath, ["--input-type=module", "-e", ext], { env: env({ HARTLIB_URL: CLOSED }), encoding: "utf8" })
  if (e.status !== 0 && e.stderr.includes("ERR_UNKNOWN_FILE_EXTENSION"))
    e = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", ext], { env: env({ HARTLIB_URL: CLOSED }), encoding: "utf8" })
  const got = e.status === 0 ? JSON.parse(e.stdout) : {}
  check(
    "pi extension: one hidden note on the first prompt of a new session",
    got.first?.message?.content?.includes("lane: pi") && got.first.message.display === false && got.second === null && got.resumed === null,
    e.stderr || e.stdout,
  )
}
