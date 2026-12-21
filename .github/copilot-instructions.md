# Copilot instructions for this repository

Enterprise end-to-end functional test framework: Playwright + TypeScript, for UI, API, accessibility,
visual and web-performance tests, with a quality gate and branded reports. Read `README.md` first.

It serves **one client with several applications** (`health-wealth`, `retirement`, `scoping`, `surveys`) that share
client data but have their own sign-in and end users (personas). Everything app-specific lives in `src/apps/<app>/`
and `tests/apps/<app>/`; the framework, shared client data and cross-app journeys are shared.

## Layout

Only six top-level folders (plus `.github/` and `.vscode/`):

- `config/` – all configuration: `playwright.config.ts` (+ `.merge`, `.service`), `environments/<env>.json`,
  `quality-gate.json`, `report-branding.cfg`, `.env.example` (local `.env` / `.env.<env>` go here, git-ignored),
  `eslint.config.mjs`, `docker/`, `ci/azure-pipelines.yml`. Prettier settings are in `package.json`.
- `src/apps/<app>/` – one folder per application: `fixture.ts` (the app's test API: base fixtures + its page objects,
  domain API client and data), `pages/` (`sign-in.page.ts`, `home.page.ts`, ...), `api/<app>.api.ts`,
  `<app>.types.ts` (schema of its data file). `src/apps/cross-app.fixture.ts` gives `openApp(app, persona)`.
- `src/base/` – framework foundation shared by all apps: `fixtures/base.fixture.ts` (`env`, `secrets`, `app`,
  `appSettings`, `clients`, `persona`, `account`, `api`, `log`, `data`, `a11y`, `webVitals`; exported by `index.ts`),
  `pages/` (`base.page.ts`, `sign-in.page.ts`, `components/` with the shared `AppHeader`), `api/` (typed client),
  `types/` (personas, shared client data schemas), `settings/` (environment + apps settings, secrets, global setup).
- `src/utils/` – `env.ts` (typed dotenv wrapper and the `PATHS` of the repository layout), logger, redaction, retry,
  data generator, test-data loader, a11y and web-vitals helpers, secret scanner, artifact sweep.
- `src/reporting/` – custom reporter, quality gate, Excel/Markdown/Word report writers, test inventory.
- `tests/` – `apps/<app>/` with `setup/auth.setup.ts` (signs every persona in), `ui/`, `e2e/` (+ `seed.spec.ts`),
  `api/`, `a11y/`, `visual/`; `cross-app/`; `setup/health.setup.ts` (every app); `unit/`; `data/<env>/<app>.json`
  (personas) and `data/<env>/shared/clients.json` (client data); `plans/<app>-test-plan.md`.
- `scripts/` – launchers (`Start_E2ETest.bat`, `start_e2etest.sh`), secrets-file scripts, and the TypeScript CLI tools
  (run, preflight, Word report, secret scan, report opener).
- `docs/` – `Playwright-Tutorial.md`, the complete Playwright guide; point people with Playwright questions to it.
- `results/` – git-ignored output: `runs/<run>/` (all reports), `execution-logs/`, `analysis/`, `.auth/` (sign-in state).

The Playwright config is not at the root: run tests with `npm run pw -- <args>` (or `npx playwright test -c
config/playwright.config.ts <args>`). Projects are named `<app>-<kind>` (`health-wealth-chromium`, `retirement-api`,
`*-visual`, plus `unit` and `cross-app`); health checks and sign-in run as dependencies. ESLint runs with
`npm run lint` (`-c config/eslint.config.mjs`). New apps: `npm run new:app -- <id> --name "..." --code XY`.

## Imports

Use the tsconfig path aliases, never relative `../` imports across folders: `@apps/*`, `@fixtures`, `@pages/*`,
`@components/*`, `@api/*`, `@models/*` (src/base/types), `@settings/*`, `@utils/*`, `@reporting/*`. Specs of an app
import `test`/`expect` from `@apps/<app>/fixture`; cross-app specs from `@apps/cross-app.fixture` (only `tests/unit`
and `tests/setup/health.setup.ts` use `@playwright/test`). ESLint enforces this.

## Writing tests

- One behaviour per test; title says the expected behaviour ("member changes their contribution rate").
- Put the spec in `tests/apps/<app>/<kind>/`; pick the end user with `test.use({ persona: 'member' })` (`null` for
  signed out); get their details with `account()` and shared client data with the `clients` fixture.
- Tag every test with its app (`@health-wealth`, ...) and: `@smoke` (critical path, fast), `@regression`, `@critical` (business-critical), `@destructive`
  (creates/changes/deletes data: skipped where `allowDestructive` is false), `@a11y`, `@visual`, `@perf`, `@api`.
- Page objects hold locators (readonly fields) and actions only. **Assertions live in the specs**; page objects may
  wait for readiness (`waitFor`) but never import `expect`. Page objects of an app go in `src/apps/<app>/pages/`;
  UI parts shared by the apps go in `src/base/pages/components/`.
- Never `new SomePage(page)` in a spec: register page objects in `src/apps/<app>/fixture.ts` and inject them.
- Locators: `getByRole`, `getByLabel`, `getByTestId` (attribute per app: `testIdAttribute`). No XPath, no CSS chains tied to layout.
- Web-first assertions only (`await expect(locator).toBeVisible()`). Never `waitForTimeout`, `networkidle` or `force: true`.
- Use `test.step` for multi-stage flows.
- Link each test to its plan scenario: `annotation: { type: 'scenario', description: 'HW-E1' }` (ids from
  `tests/plans/<app>-test-plan.md`, prefixed with the app code).
- Data: app data in `tests/data/<env>/<app>.json` (schema in `src/apps/<app>/<app>.types.ts`, fixture `<app>Data`),
  client data shared by all apps in `tests/data/<env>/shared/clients.json` (`clients` fixture); generated data via
  the `data` fixture (faker, seedable with `E2E_DATA_SEED`). Real personal data never goes in test data.
- Hybrid tests: seed and clean up through the app's API client (delete what the test created), not through the UI.
- API: domain operations in `src/apps/<app>/api/<app>.api.ts`, `expectStatus`, bodies validated with zod schemas via
  `ApiClient.parse`.
- Tests must be independent and parallel-safe: create their own data with unique names (`data.uniqueId()`).

## Security rules (always)

- Never put passwords, tokens, API keys or connection strings in code, test data, `config/.env`, settings, logs or chat.
  Read them with `secrets.get('NAME')` (for a persona's password use `account().password()`); list the NAME in the app's
  `apps.<app>.requiredSecrets` (or the shared `requiredSecrets`) in `config/environments/<env>.json`.
- Enter secrets with `BasePage.fillSecret()` (never `fill()`), so values do not appear in step titles and reports.
- Never open, read or print files in `~/.pw-secrets/`, any `*.secrets.env` file, or `.env` files.
- Do not log response bodies that can contain tokens; the logger redacts, but don't rely on it.
- Run `npm run scan:secrets` after changes; it must report no findings.

## Validation

- `npm run verify` – typecheck, lint, dead-code check, secret scan, framework unit tests (no browser needed).
- `npm run test:smoke` – smoke suite against `TEST_ENV` (default dev).
- Never run tests against `staging` or `prod` on your own: those need a human to type `RUN`.
