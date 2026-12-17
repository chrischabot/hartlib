# Scheduling an inquiry on each host

Every host runs the same sitting; only the scheduler differs. The notebook
always lives in the library, never only in a scheduler's prompt, so that any
host can pick the inquiry up and the owner can read it. This is carried over
from the research-loop skill.

Use this prompt everywhere, with the inquiry's id:

```
Use the hartlib-long-inquiry skill to run exactly one sitting of Hartlib inquiry ID.
```

After you create the schedule, record its host and handle in the notebook's
current state. When the inquiry closes, cancel the schedule with the same handle.

## Choose a cadence

Each sitting is a full agent turn, so cadence sets the cost. A one-minute
cadence for 24 hours is about 1,440 turns. A budget of 40 sittings at
five-minute intervals runs a little over three hours. Choose the shortest
cadence the owner is willing to pay for: shorter intervals finish sooner but do
not make an individual sitting better. A sweep of forums needs a daily or
weekly cadence, not minutes.

## Codex app

Use a thread automation (a heartbeat) when the inquiry should continue in the
current thread, which keeps continuity with the conversation. Create it with the
automation tool (`automation_update`), and delete it with the same tool. Use a detached
scheduled automation against a workspace for inquiries that run for days. Stop
by deleting the automation. If an automation already owns this inquiry, update
it instead of creating a second one.

## Claude Code

Choose one of the following, from shortest to longest-lived:

- **Dynamic loop (`/loop` with no interval).** At the end of each sitting,
  schedule the next wake-up with `ScheduleWakeup`, passing the same prompt and a
  delay of 60 to 3,600 seconds. Stop by calling `ScheduleWakeup` with
  `stop: true`. The loop lives in the current session.
- **Fixed interval (`/loop 5m PROMPT`).** The session wakes on a fixed interval
  while it stays open. Stop it with `CronList` and `CronDelete`, or by ending
  the session.
- **Desktop scheduled task.** Each run starts a fresh session, which suits
  inquiries that run for days. Stop it by deleting the task.
- **Cloud scheduled task (`/schedule`).** Runs in a cloud container at most
  hourly. Because the notebook and everything filed live in the library, the
  container needs nothing but the Hartlib connection. Cloud runs do not load
  personal skills, so the method reaches them through `brief` and `guide`.

## Shell runner (Codex CLI, Pi, Cursor, Antigravity and any other agent)

Run one fresh agent session per sitting from cron or a small loop, passing the
prompt above to the agent's non-interactive mode (`claude -p`, `codex exec`,
`agy -p`). Give the agent its file tools, web search, web fetch and the Hartlib
connection, and no other shell commands; an unattended sitting reads untrusted
pages and should have nothing else within reach. Fresh sessions make each sitting start from the notebook alone,
which is the cleanest test of whether the notebook holds enough.

## Through the owner's dispatcher

Where the owner runs a dispatcher that starts agents on request, leave a
`request` addressed to the lane that should run the next sitting instead of
creating a schedule of your own.

## Without a scheduler

On a host with no scheduler, tell the owner the inquiry is ready and that each
"run the next sitting" message advances it by one step.
