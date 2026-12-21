---
name: e2e-run
description: Configure an environment and preflight a test run; never starts runs against protected environments
---

# Configure and preflight a run

## Inputs

- **Environment** and **suite** (`smoke`, `regression`, `cross-browser`, `api`, `a11y`, `visual`, `cross-app`, `full`).
- Optional: which **apps** (`--apps health-wealth,retirement`; default all), an app to enable (its URLs), a new
  environment to add (name, apps and URLs, whether it is protected), browsers, workers, retries.

## Steps

1. **Configure.** To enable an app, set `apps.<app>.baseUrl`, `apiBaseUrl`, `healthPath` and `"enabled": true` in
   `config/environments/<env>.json`, and the persona usernames in `tests/data/<env>/<app>.json`. To add an environment,
   copy `config/environments/qa.json` to `<name>.json` and `tests/data/qa/` to `tests/data/<name>/`, then set `name`,
   `description` and each app's URLs. For anything shared or production-like set
   `"requireConfirmation": true` and `"allowDestructive": false`. Never put secrets in this file.
2. **Preflight.** Run `npm run preflight -- <env>`. Explain every WARN/FAIL with the fix
   (missing browsers → `npx playwright install --with-deps`; missing secrets → `/e2e-secrets`; unreachable → VPN/URL).
3. **Dry run.** List what would run: `npm run pw -- --list --project=*-chromium --project=*-api`
   with `TEST_ENV=<env>` and the suite's `--grep`. Report the count per project and tag.
4. **Run** only when the environment has `requireConfirmation: false` (for example `dev`):
   `npm run e2e -- <env> <suite> [--apps a,b]`. Otherwise give the user the command to run themselves
   (`scripts\Start_E2ETest.bat <env> <suite>` or `./scripts/start_e2etest.sh <env> <suite>`), which asks them to type `RUN`.
5. Report the outcome, the quality gate table from `results/runs/<run>/summary.md`, and next steps (`/e2e-analyze`).

## Rules

- Never pass `--confirm RUN` or set `E2E_CONFIRM` yourself.
- Never edit secrets files.
