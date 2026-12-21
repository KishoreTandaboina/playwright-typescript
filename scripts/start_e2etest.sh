#!/usr/bin/env sh
# Starts an E2E run: shows the plan, asks for a typed RUN on protected environments, then runs Playwright.
# Usage: ./scripts/start_e2etest.sh [env] [suite] [--confirm RUN] [-- playwright args]
set -eu
cd "$(dirname "$0")/.."
if [ ! -d node_modules/@playwright/test ]; then
  echo "Dependencies are missing. Run: npm ci && npx playwright install --with-deps" >&2
  exit 1
fi
exec node node_modules/tsx/dist/cli.mjs scripts/run.ts "$@"
