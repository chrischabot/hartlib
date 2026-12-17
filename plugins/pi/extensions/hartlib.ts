// Pi has no command hooks; this extension is its session-start hook.
// Before the first prompt of a new session it adds one hidden note: the library is connected, and how many notices wait.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
// @ts-ignore: plain JavaScript shared with the other harnesses' hooks
import { reminder, waiting } from "../scripts/hartlib-lib.mjs"

const LANE = "{{LANE}}"

export default function (pi: ExtensionAPI) {
  let told = false

  pi.on("session_start", async (event) => {
    // A resumed or forked session already carries the note in its history.
    told = event.reason === "resume" || event.reason === "fork"
  })

  pi.on("before_agent_start", async (event) => {
    if (told || event.messageType !== "user") return
    told = true
    return {
      message: { customType: "hartlib", content: reminder(LANE, await waiting(LANE)), display: false },
    }
  })
}
