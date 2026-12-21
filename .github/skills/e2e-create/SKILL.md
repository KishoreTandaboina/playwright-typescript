---
name: e2e-create
description: Create end-to-end tests (UI or API) from requirements, a user story or a manual test case, following this framework's conventions
---

# Create end-to-end tests

Turn requirements into maintainable tests that follow `.github/copilot-instructions.md`.

## Inputs

Read these from the text after the command, and ask if unclear:

- **Application and area**: for example `retirement contributions`. The app is one of the ids in
  `config/environments/<env>.json` → `apps` (`health-wealth`, `retirement`, `scoping`, `surveys`). Decides
  `tests/apps/<app>/ui/` (single page), `tests/apps/<app>/e2e/` (business flow) or `tests/apps/<app>/api/` (API), and
  `src/apps/<app>/pages/`. Journeys across apps go in `tests/cross-app/`. A new app: `npm run new:app -- <id>` first.
- **Persona**: which end user of the app (from `tests/data/<env>/<app>.json`, e.g. `member`, `admin`), or signed out.
- **Scenarios**: user story, acceptance criteria, manual test case or URL to explore.
- **Tags**: `@smoke`, `@regression`, `@critical`, `@destructive` as appropriate. Ask whether the flow creates or changes data.
- **Credentials**: which accounts the flow needs. Ask for secret NAMES only, never values.

## Steps

1. **Explore.** For UI flows, use the `playwright-test-planner` agent (or the `playwright` MCP browser tools)
   against the dev environment, starting from `tests/apps/<app>/e2e/seed.spec.ts`. Add the scenarios to
   `tests/plans/<app>-test-plan.md` with the next free ids (`<CODE>-E4`, ...), steps and expected results. For APIs, read the OpenAPI document if one exists.
2. **Page objects.** Reuse or extend `src/apps/<app>/pages/*.page.ts` (extend `BasePage`, set `path` and `readyLocator`)
   and shared components in `src/base/pages/components/` (e.g. `AppHeader`). Add locators as readonly fields using
   `getByRole`/`getByLabel`/`getByTestId` and intent-level actions. **No assertions in page objects** (ESLint blocks
   `expect` there); expose locators so specs assert. Use `fillSecret()` for any secret. Register new page objects in
   `src/apps/<app>/fixture.ts`; add API operations to `src/apps/<app>/api/<app>.api.ts`.
3. **Tests.** Write tests with the `playwright-test-generator` agent or directly. Import `test`/`expect` from
   `@apps/<app>/fixture` and other modules through path aliases (`@apps/*`, `@pages/*`, `@models/*`, `@utils/*`).
   Set the persona with `test.use({ persona })`, tag with `@<app>`, link the scenario id. One behaviour per
   test, tagged, with `test.step` for multi-stage flows and web-first assertions in the spec. Static data goes in
   `tests/data/<env>/<app>.json` (every environment; extend the schema in `src/apps/<app>/<app>.types.ts`) or, when
   every app uses it, `tests/data/<env>/shared/`. Seed preconditions through the app's API rather than the UI. API tests validate bodies with zod schemas.
4. **Secrets.** If new secrets are needed (e.g. a new persona's password), add their NAMES to
   `apps.<app>.requiredSecrets` in each `config/environments/<env>.json` and tell the user to run `/e2e-secrets`.
5. **Verify.** Run `npm run typecheck`, `npm run lint`, `npm run scan:secrets`, then the new tests:
   `npm run pw -- <file> --project=<app>-chromium` (or `--project=<app>-api`). Fix failures with the
   `playwright-test-healer` agent. Run them 3 times with `--repeat-each=3` to catch flakiness.

## Rules

- Never hard-code secrets, sleeps (`waitForTimeout`), `networkidle` or `force: true`.
- Never run against `staging` or `prod`.
- Report: files created or changed, the scenarios covered, tags, any new secret names, and the test results.
