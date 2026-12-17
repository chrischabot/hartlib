#!/bin/sh
# Everything that must hold before a change is committed or deployed. CI runs this same file.
#   sh scripts/ready.sh          all of it
#   sh scripts/ready.sh --fast   static checks, and the unit tests that the changes since origin/main can affect
set -eu
cd "$(dirname "$0")/.."
repo=$(pwd)
bin="$repo/server/node_modules/.bin"
[ -x "$bin/vitest" ] || { echo "Dependencies are missing. Run: cd server && pnpm install" >&2; exit 1; }

step() {
  label=$1 dir=$2
  shift 2
  printf '\n==> %s\n' "$label"
  if ! (cd "$repo/$dir" && "$@"); then
    printf '\nFAILED: %s\nRun it alone: (cd %s && %s)\n' "$label" "$dir" "$*" >&2
    exit 1
  fi
}

step "Generate the handbook and the client" server node scripts/bundle-handbook.mjs
step "Build the reading room" server node scripts/build-web.mjs
step "Format and lint" . "$bin/biome" check --error-on-warnings
step "Types" server "$bin/tsc" --noEmit
step "Types of the tests" server "$bin/tsc" --noEmit --project tests/tsconfig.json
step "Import boundaries" server "$bin/depcruise" src web --config .dependency-cruiser.cjs --output-type err-long
step "Dead code" server "$bin/knip" --no-progress --treat-config-hints-as-errors
step "Documentation references" . node scripts/docs.mjs

if [ "${1:-}" = "--fast" ]; then
  step "Affected unit tests" server "$bin/vitest" run --project unit --changed origin/main --passWithNoTests
  printf '\nThe fast checks pass. Before committing, run: sh scripts/ready.sh\n'
  exit 0
fi

step "Secrets" . node scripts/secrets.mjs
step "Unit and integration tests" server "$bin/vitest" run
step "Installer" . node installer/test.mjs
step "Trial stand-in and grader" . python3 handbook/trial/test_trial.py
printf '\nReady.\n'
