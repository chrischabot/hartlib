#!/usr/bin/env node
// Tests the installer end to end, as a user runs it: `node installer/test.mjs`.
// Everything happens in a temporary directory with its own home; the real home is never read or written.
// HARTLIB_TEST_BINARIES=1 also checks the built packages with the harness CLIs that are on PATH.
// The steps are in test/. Each starts from what the one before it left, so their order matters.

import { rmSync } from "node:fs"
import { build } from "./test/build.mjs"
import { keptChoices, keptFiles, lanesAndAuth, opencodeForms } from "./test/configs.mjs"
import { dryRun, installHome } from "./test/install.mjs"
import { projectInstall } from "./test/project.mjs"
import { doctor, installTwice } from "./test/rerun.mjs"
import { installedScripts } from "./test/scripts.mjs"
import { count, ROOT } from "./test/support.mjs"
import { uninstall } from "./test/uninstall.mjs"

dryRun()
installHome()
await installedScripts()
installTwice()
doctor()
lanesAndAuth()
keptChoices()
keptFiles()
uninstall()
projectInstall()
opencodeForms()
build()

rmSync(ROOT, { recursive: true, force: true })
console.log(`${count.passed} passed, ${count.failed} failed`)
process.exit(count.failed ? 1 : 0)
