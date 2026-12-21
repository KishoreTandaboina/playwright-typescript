# Playwright + TypeScript end-to-end test framework

A reusable framework for enterprise end-to-end **functional** test automation. One code base covers UI
(desktop and mobile browsers), API, accessibility, visual regression and web-performance checks, with a
quality gate, branded client reports, hardened secret handling and Copilot AI agents.

It is organised for **one client with several applications** (here an insurance client: Health and Wealth,
Retirement Benefits, Scoping, Surveys) that share the client's data but have their own sign-in and end users.
Each application has its own page objects, tests, personas and settings; client data and the framework are shared.

- **Portable:** no machine paths or client data in the framework. One settings file per environment
  (`config/environments/<env>.json`), machine settings in a git-ignored `config/.env` validated by a typed wrapper.
- **Layered:** page objects and a typed API client behind Playwright fixtures; tests read like the business flow.
- **Reliable:** health checks fail fast when an environment is down, sign-in happens once per run, web-first
  assertions, retries with flaky-test tracking, safe API retries, traces/screenshots/videos for failures.
- **Quality gate:** `config/quality-gate.json` is checked after every run (and after merging CI shards). A failed rule
  fails the run with a nonzero exit code.
- **Reports:** per run, the Playwright HTML report, JUnit, JSON, Allure results, an Excel summary, a Markdown
  summary (also the CI job summary) and a daily execution log; on demand, a branded Word report.
- **Safe by default:** secrets outside the repository (or in Azure Key Vault), redaction everywhere, secret scan,
  artifact sweep, typed `RUN` confirmation for protected environments, destructive tests blocked there.
- **AI-assisted:** Playwright planner/generator/healer agents, MCP servers and six Copilot skills.

**New to Playwright?** Start with the [Playwright tutorial](docs/Playwright-Tutorial.md): one document covering
locators, assertions, fixtures, POM, API and network testing, debugging, CI/CD, flaky tests, a FAQ and a cheat sheet.

The command-line tools never call an AI model. Planning, generating, healing and analysis happen in Copilot chat.

## Contents

- [Quick start](#quick-start)
- [Technology stack](#technology-stack)
- [Applications under test](#applications-under-test)
- [Architecture](#architecture)
- [Project layout](#project-layout)
- [Running tests](#running-tests)
- [Environments](#environments)
- [Writing tests](#writing-tests)
- [Quality gate](#quality-gate)
- [Secrets](#secrets)
- [Results, reports and logs](#results-reports-and-logs)
- [AI agents, skills and MCP servers](#ai-agents-skills-and-mcp-servers)
- [CI/CD](#cicd)
- [Security](#security)
- [Development](#development)

## Quick start

1. **Install prerequisites:** Node.js 20.18+ (24 LTS recommended) and Git. Docker is optional.
2. **Install dependencies and browsers:**

   ```powershell
   npm ci
   npx playwright install --with-deps chromium   # add firefox webkit for cross-browser runs
   ```

3. **Create your private secrets file** for the environment (outside the repository, owner-only access):

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\New-SecretsFile.ps1 -Environment dev   # Windows
   ./scripts/new-secrets-file.sh dev                                                          # Linux / macOS
   ```

   Open `~/.pw-secrets/e2e.dev.secrets.env` and replace each `REPLACE_ME` with the test users' passwords
   (`HEALTH_WEALTH_MEMBER_PASSWORD`, `HEALTH_WEALTH_ADMIN_PASSWORD`, ... one per app persona). Only the secrets of
   **enabled** apps are required.

4. **Check the machine:** `npm run preflight` (add `-- --offline` to skip network checks).
5. **Run the smoke suite:** `npm run e2e -- dev smoke` (or `scripts\Start_E2ETest.bat dev smoke`, `./scripts/start_e2etest.sh dev smoke`).
6. **Open the reports:** `npm run report:html`, `npm run report:allure`, and create the Word report with
   `npm run report:word`.
7. **Enable an application:** set its `baseUrl`, `apiBaseUrl` and `"enabled": true` under `apps` in
   `config/environments/<env>.json`, and its users in `tests/data/<env>/<app>.json`. Until then its tests are
   listed and reported as skipped.
8. **Brand the reports** for the client in [config/report-branding.cfg](config/report-branding.cfg).

## Technology stack

| Area                     | Technology                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Test runner, browsers    | Playwright Test 1.66 (Chromium, Firefox, WebKit, Edge, mobile emulation)                                   |
| Language                 | TypeScript 6 (strict), run with Playwright's loader and `tsx` for tools                                    |
| Configuration validation | zod 4 (environment settings, quality gate, API contracts)                                                  |
| Logging                  | winston + daily rotating JSON logs, per-test logs, redaction                                               |
| Test data                | @faker-js/faker (seedable), JSON data files                                                                |
| API testing              | Playwright `APIRequestContext` + typed `ApiClient` + zod schemas                                           |
| Accessibility            | axe-core (`@axe-core/playwright`), WCAG 2.1 AA                                                             |
| Visual regression        | Playwright `toHaveScreenshot`                                                                              |
| Web performance          | Navigation Timing, Largest Contentful Paint, Cumulative Layout Shift                                       |
| Reporting                | Playwright HTML, JUnit, JSON, blob; Allure; Excel (`write-excel-file`); Word (`docx`); Markdown            |
| Secrets                  | Private dotenv file, environment variables, Azure Key Vault (`@azure/identity`, `@azure/keyvault-secrets`) |
| Cloud browsers           | Azure Playwright Workspaces (`@azure/playwright`)                                                          |
| Quality                  | ESLint 10 + typescript-eslint + eslint-plugin-playwright, Prettier, secret scanner                         |
| CI/CD                    | GitHub Actions (sharded, merged reports), Azure Pipelines, Docker (official Playwright image)              |
| AI                       | Playwright test agents (planner, generator, healer), Playwright MCP, GitHub MCP, Azure MCP, Copilot skills |

## Applications under test

One client, several applications. They share the client's data (clients, schemes, members) but each has its own URL,
login page, end users and API:

| App id          | Application         | Scenario code | Personas (end users) |
| --------------- | ------------------- | ------------- | -------------------- |
| `health-wealth` | Health and Wealth   | `HW`          | `member`, `admin`    |
| `retirement`    | Retirement Benefits | `RET`         | `member`, `admin`    |
| `scoping`       | Scoping             | `SCO`         | `member`, `admin`    |
| `surveys`       | Surveys             | `SUR`         | `member`, `admin`    |

The apps ship **disabled** with placeholder URLs (`https://<app>.<env>.example.test`): their tests are listed and
reported as skipped with the reason until you set the real URLs and `"enabled": true` in
`config/environments/<env>.json`. Each app starts with a scaffold of working tests (sign-in page, wrong password,
member and admin home, API health, accessibility, page-load budget, visual baseline, AI-agent seed) that you adapt
to the app's real screens.

| What                             | Where                                                                                              |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| App code (page objects, fixture) | `src/apps/<app>/` - `pages/`, `api/<app>.api.ts`, `<app>.types.ts`, `fixture.ts`                   |
| App tests                        | `tests/apps/<app>/` - `setup/` (signs every persona in), `ui/`, `e2e/`, `api/`, `a11y/`, `visual/` |
| App settings per environment     | `config/environments/<env>.json` → `apps.<app>` (URLs, enabled, secret names, test-id attribute)   |
| App users per environment        | `tests/data/<env>/<app>.json` → `personas` (usernames and the NAME of each password secret)        |
| Client data shared by all apps   | `tests/data/<env>/shared/clients.json` (clients, schemes, members), `clients` fixture              |
| Journeys across apps             | `tests/cross-app/` with `openApp(app, persona)` from `@apps/cross-app.fixture`                     |
| Test plan per app                | `tests/plans/<app>-test-plan.md` (scenario ids such as `HW-E1`)                                    |

**Add another application** with one command; it creates all of the above (never overwriting existing files) and adds
the app, disabled, to every environment file:

```powershell
npm run new:app -- pensions-admin --name "Pensions Administration" --code PA --personas member,adviser,admin
```

[tests/README.md](tests/README.md) explains every test folder and why it matters.

## Architecture

```mermaid
flowchart LR
  subgraph Tests["tests/"]
    APPS["apps/&lt;app&gt;/ setup, ui, e2e, api, a11y, visual"] --- XAPP[cross-app/]
  end
  subgraph Framework["src/"]
    AFX["apps/&lt;app&gt;/fixture.ts: page objects + domain API"] --> FX[base fixtures]
    FX --> PO[base pages + components]
    FX --> AC[typed API client]
    FX --> H[a11y / web vitals]
    FX --> CFG[env + apps + secrets]
    FX --> LOG[logger + redaction]
  end
  Tests --> AFX
  CFG --> ENVF[(config/environments + .env)]
  FX --> TD[(tests/data/env: app personas + shared clients)]
  CFG --> SEC[(~/.pw-secrets / env vars / Key Vault)]
  subgraph Reporting
    REP[e2e-reporter] --> GATE{quality-gate.json}
    REP --> OUT[(summary.json / .md / .xlsx / execution log)]
    OUT --> WORD[Word report]
  end
  Tests --> REP
  PW[Playwright HTML / JUnit / Allure] --- REP
```

**Run lifecycle:** global setup validates the environment, enforces the `RUN` confirmation, loads Key Vault
secrets and reports missing secret names (of enabled apps) → per app, the `<app>-health` project checks the web app
and API are reachable → `<app>-setup` signs every persona in once and saves one session per persona → the app's UI
projects start each test signed in as its persona, its API project runs in parallel → `cross-app` journeys run after
the apps they use are signed in → the reporter writes every report (with results per app), sweeps secrets from text
artifacts, applies the quality gate and sets the exit code.

## Project layout

Six folders hold everything (plus `.github/` and `.vscode/`, which GitHub and VS Code require at the root):

```text
config/                      ALL configuration
  playwright.config.ts         projects per app (<app>-health/setup/chromium/.../api/visual), reporters, artifacts
  playwright.merge.config.ts   report merge for sharded CI runs
  playwright.service.config.ts Azure Playwright Workspaces (cloud browsers)
  environments/<env>.json      one settings file per environment (apps and their URLs, safety flags, secret names, budgets)
  quality-gate.json            the only quality gate file
  report-branding.cfg          Word report branding (+ AIS-Logo.png)
  .env.example                 template for config/.env and config/.env.<env> (git-ignored)
  eslint.config.mjs            lint rules (Prettier settings are in package.json)
  docker/                      Dockerfile, docker-compose.yml
  ci/azure-pipelines.yml       Azure DevOps pipeline (GitHub Actions must stay in .github/workflows)
src/                         framework code
  apps/<app>/                  one folder per application (@apps/<app>/...)
    fixture.ts                   the app's test API: base fixtures + its page objects, API client, data
    pages/                       sign-in.page.ts, home.page.ts, ... (locators + actions, no assertions)
    api/<app>.api.ts             domain API client (typed with zod)
    <app>.types.ts               schema of tests/data/<env>/<app>.json
  apps/cross-app.fixture.ts    openApp(app, persona) for journeys across apps
  base/                        foundation shared by every app
    fixtures/                    base.fixture.ts (app, persona, account, clients, api, log, data, a11y, ...) (@fixtures)
    pages/                       base.page.ts, sign-in.page.ts, components/ (shared header) (@pages, @components)
    api/                         typed API client
    types/                       app personas, shared client data schemas (@models/*)
    settings/                    environment + apps settings, secrets, global setup (@settings/*)
  utils/                       env.ts (typed dotenv + PATHS), logger, redaction, retry, data generator,
                               test-data loader, a11y + web-vitals helpers, secret scanner, artifact sweep
  reporting/                   custom reporter, quality gate, Excel / Markdown / Word writers
tests/                       everything about tests
  apps/<app>/                  one folder per application:
    setup/auth.setup.ts          signs every persona in once, saves results/.auth/<app>--<persona>.json
    ui/  e2e/  api/  a11y/  visual/   single pages, business flows (+ seed.spec.ts), API, WCAG, screenshots
  cross-app/                   journeys that span several apps (shared client data)
  setup/health.setup.ts        reachability check, run for every app
  unit/                        framework self-tests
  data/<env>/                  <app>.json (personas), shared/clients.json (client data used by every app)
  plans/                       <app>-test-plan.md, cross-app-test-plan.md
scripts/                     launchers (Start_E2ETest.bat, start_e2etest.sh), secrets-file scripts,
                             CLI tools (run, preflight, Word report, secret scan, report opener)
results/                     git-ignored output: runs/<run>/, execution-logs/, analysis/, .auth/
docs/                        Playwright-Tutorial.md – the complete Playwright learning guide
```

At the root only the files tools require there remain: `package.json` (scripts, Prettier settings),
`package-lock.json`, `tsconfig.json` (strict TypeScript, path aliases), `README.md`, `.gitignore`,
`.gitattributes`, `.editorconfig` and `.npmrc`. Private secrets live outside the repository in `~/.pw-secrets/`.

**Because the Playwright config is in `config/`,** run Playwright through npm: `npm run pw -- <args>` (for example
`npm run pw -- tests/apps/health-wealth/ui --project=health-wealth-chromium --headed`), or pass `-c config/playwright.config.ts` to `npx playwright test`.
The VS Code Playwright extension finds the config automatically; `.vscode/settings.json` points the ESLint extension at
`config/eslint.config.mjs`. All paths are resolved from the repository root (`PATHS` in
[src/utils/env.ts](src/utils/env.ts)), so commands work from any folder.

## Running tests

| Command                                          | What it runs                                                                            |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `npm run e2e -- <env> <suite> [--apps a,b]`      | The launcher: prints the plan, asks for `RUN` on protected environments, runs the suite |
| `npm test`                                       | Every app: health, sign-in, Chromium UI and API tests                                   |
| `npm run test:smoke` / `test:regression`         | `@smoke` tests / everything on Chromium + API                                           |
| `npm run test:cross-browser`                     | UI suites on Chromium, Firefox, WebKit and Pixel 7                                      |
| `npm run test:api` / `test:a11y` / `test:visual` | One layer only, every app                                                               |
| `npm run test:cross-app`                         | Journeys across apps                                                                    |
| `npm run test:unit`                              | Framework unit tests                                                                    |
| `npm run test:ui` / `test:debug` / `codegen`     | Playwright UI mode, debugger, recorder                                                  |
| `npm run test:azure -- --project=*-chromium`     | Same suite on Azure Playwright Workspaces cloud browsers                                |

**Projects are named `<app>-<kind>`**, so you pick apps and kinds with patterns:

```powershell
npm run pw -- --project=health-wealth-chromium                    # one app, one browser
npm run pw -- --project="retirement-*"                            # one app, every kind
npm run pw -- --project=*-api                                     # API tests of every app
npm run pw -- tests/apps/surveys/e2e --project=surveys-chromium   # one folder
npm run e2e -- qa smoke --apps health-wealth,retirement           # launcher, two apps only (E2E_APPS)
```

Per app: `<app>-health` → `<app>-setup` → `<app>-chromium` / `-firefox` / `-webkit` / `-edge` (needs Microsoft
Edge) / `-mobile-chrome` and `<app>-visual`; `<app>-health` → `<app>-api`. Plus `unit` and `cross-app`. Health
checks and sign-in run automatically as dependencies; when one fails, dependent tests are reported as _did not run_
and count as failed in the gate.

**Suites of the launcher:** `smoke`, `regression`, `cross-browser`, `api`, `a11y`, `visual`, `cross-app`, `full`.
Pass Playwright options after `--`, for example `npm run e2e -- qa regression -- --headed --workers=2`.

**Useful environment variables:** `TEST_ENV`, `E2E_APPS` (run some apps only), `<APP>_BASE_URL` /
`<APP>_API_BASE_URL` (point one app at another deployment, e.g. `HEALTH_WEALTH_BASE_URL`), `E2E_WORKERS`,
`E2E_RETRIES`, `E2E_MAX_FAILURES`, `E2E_DATA_SEED` (reproduce generated data), `LOG_LEVEL`.
Set them in your shell, in `config/.env`, or in `config/.env.<env>` for one environment (copy [config/.env.example](config/.env.example));
precedence is shell/CI > `.env.<env>` > `.env`. [src/utils/env.ts](src/utils/env.ts) validates them on start-up and fails with the
variable name if one is invalid. Never put secrets in `.env` files.

**Visual baselines** depend on browser and OS. Create and update them in the CI image:
`docker compose -f config/docker/docker-compose.yml run --rm e2e --project=*-visual --update-snapshots`, and review the images in the pull request.

## Environments

Each `config/environments/<env>.json` is validated on load; unknown keys and invalid values stop the run with a clear
message. Never put secrets in these files.

| Key                              | Meaning                                                                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps.<app>`                     | One entry per application: `displayName`, `enabled`, `baseUrl`, `apiBaseUrl`, `healthPath`, `requiredSecrets` (its persona passwords), `testIdAttribute` |
| `requireConfirmation`            | `true`: every run needs a typed `RUN` (or `--confirm RUN` for unattended runs)                                                                           |
| `allowDestructive`               | `false`: tests tagged `@destructive` are never run                                                                                                       |
| `requiredSecrets`                | Secret NAMES every app needs (shared accounts); values come from the secrets file, env vars or Key Vault                                                 |
| `keyVaultUrl`                    | Azure Key Vault to read missing secrets from (`DefaultAzureCredential`)                                                                                  |
| `retries`, `workers`, `timeouts` | Run tuning; CI uses at least 2 retries                                                                                                                   |
| `failOnConsoleErrors`            | Fail tests whose page logs browser console errors                                                                                                        |
| `a11y`                           | WCAG tags, impacts that fail a test, accepted (ticketed) rule ids                                                                                        |
| `performance`                    | Page load and LCP budgets                                                                                                                                |

The repository ships `dev` and `qa` (unprotected), and `staging` and `prod` (protected: confirmation required, no
destructive tests). Production runs should be read-only `@smoke` checks.

## Writing tests

Tests of an application import `test` and `expect` from **its** fixture, which adds the app's page objects, API
client and data to the shared fixtures:

```ts
import { expect, test } from '@apps/health-wealth/fixture';

test.describe('Health and Wealth member home', { tag: '@health-wealth' }, () => {
  test.use({ persona: 'member' }); // starts signed in as this app's member (session saved by health-wealth-setup)

  test(
    'member sees their own name and client after sign-in',
    { tag: ['@smoke', '@critical'], annotation: { type: 'scenario', description: 'HW-E1' } },
    async ({ homePage, account, clients }) => {
      const user = account(); // the persona's username, display name, client; password() reads its secret
      await homePage.open();

      await expect(homePage.header.userName).toContainText(user.displayName);
      await expect(homePage.header.clientName).toHaveText(clients.client(user.clientId ?? '').name);
    },
  );
});
```

**Personas:** each app's end users are defined in `tests/data/<env>/<app>.json` (username, display name, the NAME of
the password secret, and optionally the shared client and member they belong to). The app's setup project signs each
persona in once; a test picks one with `test.use({ persona: 'admin' })`, or `persona: null` to start signed out.
`account('admin')` gives another persona's details, for example to sign in as them on the sign-in page.

**Shared client data:** `tests/data/<env>/shared/clients.json` holds the client, its schemes and members used by every
app, validated (members must belong to known clients and schemes). Use it through the `clients` fixture
(`clients.client(id)`, `clients.member(number)`, `clients.membersOf(clientId, 'retirement')`), so every app checks
against the same expected data.

**Page Object Model** ([src/apps](src/apps), [src/base/pages](src/base/pages)): page objects extend `BasePage`
(navigation, readiness waiting, `fillSecret`) or `SignInPage` (label-based sign-in shared by the apps), expose
locators as readonly fields and intent-level actions. Parts shared by the apps are components in
[src/base/pages/components](src/base/pages/components) (`AppHeader`: signed-in user, client name, sign-out, used as
`homePage.header`). **Assertions stay in the specs**, so one page object serves positive and negative tests; ESLint
rejects `expect` imports in page objects.

**Fixtures**, injected by name so specs never call `new SomePage(page)`:

| Where                               | Fixtures                                                                                                                                                                                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/base/fixtures/base.fixture.ts` | `env`, `secrets`, `app`, `appSettings`, `clients` (shared client data), `persona`, `account(persona?)`, `api` (typed client on the app's API), `log`, `data` (faker), `a11y(name)`, `webVitals(name)`, browser diagnostics; skips tests of disabled apps |
| `src/apps/<app>/fixture.ts`         | The app's page objects (`signInPage`, `homePage`, ...), domain API client (`<app>Api`) and data (`<app>Data`)                                                                                                                                            |
| `src/apps/cross-app.fixture.ts`     | `openApp(app, persona)`: opens another app in its own browser context, signed in as the persona                                                                                                                                                          |

Add a page object by creating `src/apps/<app>/pages/<name>.page.ts` and one line in `src/apps/<app>/fixture.ts`; add
API operations to `src/apps/<app>/api/<app>.api.ts`.

**Hybrid testing:** create preconditions through the app's API and clean up in fixture teardown, so UI tests only drive
the screens they verify. This makes them faster and less flaky.

**Authentication:** `tests/apps/<app>/setup/auth.setup.ts` signs every persona of the app in once per run and saves
`results/.auth/<app>--<persona>.json` (git-ignored). Sessions never leak between apps or users.

**Path aliases** (tsconfig `paths`, resolved by Playwright and `tsx`): `@apps/*`, `@fixtures`, `@pages/*`,
`@components/*`, `@api/*`, `@models/*` (`src/base/types`), `@settings/*`, `@utils/*`, `@reporting/*`. ESLint rejects
relative `../src` imports in tests.

**Test data:** static data in `tests/data/<env>/<app>.json` (validated by the app's schema in
`src/apps/<app>/<app>.types.ts`) and `tests/data/<env>/shared/`; generated data from the `data` fixture (`person`,
`address`, `reference('POL')`, `amount`, `percentage`, `freeText`, `uniqueId`).

**Conventions** (enforced by ESLint with `eslint-plugin-playwright`, Prettier, strict TypeScript and the `/e2e-review` skill):

- Tags: the app (`@health-wealth`, ...), `@smoke`, `@regression`, `@critical`, `@destructive`, `@a11y`, `@visual`, `@perf`, `@api`, `@cross-app`.
- `ui/` for single-page behaviour, `e2e/` for business flows across pages, inside `tests/apps/<app>/`.
- Locators: `getByRole`, `getByLabel`, `getByTestId` (attribute per app: `testIdAttribute`). Selectors live in page objects.
- Web-first assertions; missing `await`, `waitForTimeout`, `networkidle`, `force: true` and `page.pause()` are lint errors.
- Secrets via `secrets.get('NAME')` / `account().password()`, entered with `fillSecret()`.
- Tests are independent and parallel-safe; created records use `data.uniqueId()`.
- API responses are validated with zod schemas (`ApiClient.parse`).

## Quality gate

[config/quality-gate.json](config/quality-gate.json) is checked at the end of every run. Its `_help` block documents every field.

| Metric                                | Meaning                                                  |
| ------------------------------------- | -------------------------------------------------------- |
| `pass_rate`                           | % of executed tests that passed (flaky counts as passed) |
| `failed`, `flaky`, `skipped`          | Counts                                                   |
| `flaky_rate`                          | % of executed tests that passed only on retry            |
| `duration_p95_ms`, `run_duration_min` | Test duration p95 (nearest rank), whole-run duration     |
| `a11y_violations`                     | Blocking accessibility violations reported by tests      |
| `lcp_p95_ms`                          | Largest contentful paint p95 reported by tests           |

Rules can be scoped with `app` (for example `health-wealth`), `tag` (for example `@smoke`) and `project`. `common` rules apply everywhere; rules under
`environments.<env>` add to them, or replace a common rule with the same name. A rule without data is `N/A` unless
`required` is `true`. Use `/e2e-gate` to add or review rules.

## Secrets

Never put usernames with passwords, passwords, API keys, tokens or connection strings in code, test data, settings
files, logs or chat. Sources, in order of precedence:

1. **Environment variables** with the secret's NAME (CI secrets, pipeline variable groups).
2. **Azure Key Vault**, when `keyVaultUrl` is set: loaded once in global setup with `DefaultAzureCredential`
   (managed / workload identity in CI, `az login` locally). `HEALTH_WEALTH_MEMBER_PASSWORD` is read from secret `health-wealth-member-password`.
3. **The private secrets file** `~/.pw-secrets/<namespace>.<env>.secrets.env` (override with `PW_SECRETS_FILE` or
   `PW_SECRETS_DIR`), created by `scripts/New-SecretsFile.ps1` / `scripts/new-secrets-file.sh` with owner-only access.

Tests read them with `secrets.get('NAME')`; a missing secret fails with a message naming the key and where to put it.
`/e2e-secrets` makes code secret-safe and creates the file for you.

### How secrets are protected

**What the framework does:**

- **Location checks:** a secrets file inside `results/` is rejected; inside the repository it is flagged; on
  Linux/macOS, a file readable by others is flagged.
- **Redaction:** every log line, per-test log, error message in reports, Excel/Word cell and API log is redacted:
  registered secret values plus well-known shapes (bearer tokens, JWTs, `password=`, credentials in URLs, storage keys).
- **No secrets in step titles:** `fillSecret()` enters values without Playwright's `Fill "<value>"` step title, which
  would otherwise reach the HTML and Allure reports.
- **Artifact sweep:** after each run, registered secret values are masked in all text artifacts of the run folder
  (JSON, JUnit, Allure results, text attachments). The execution log records when it had to.
- **Secret scan:** `npm run scan:secrets` (in `verify`, preflight and CI) finds literal secrets and names the file,
  line and rule, never the value.
- **Names only:** preflight, the launcher, global setup and the execution log mention secret names and the file
  path, never values.

**What you still need to watch:**

- **Traces and videos** of failed tests record the page, including typed values and DOM. Treat `results/` as client
  data; keep `trace: 'retain-on-failure'` and do not share traces outside the team.
- **Screenshots:** mask sensitive fields (`mask: [locator]`), as the visual test does for the password.
- **Logs:** don't log response bodies that contain tokens or personal data.
- **Rotation:** use dedicated, least-privilege test accounts and rotate any secret that reached code, logs or reports.

## Results, reports and logs

Each run gets a folder `results/runs/<YYYYMMDD-HHMMSS>-<env>[-<suite>]` (with `-2`, `-3`... if two runs start in the
same second). `results/latest-run.json` points at the latest one.

| File                    | Contents                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `html/`                 | Playwright HTML report: steps, errors, traces, screenshots, videos, per-test logs. `npm run report:html` |
| `allure-results/`       | Allure results. `npm run report:allure` generates and opens the Allure report                            |
| `junit.xml`             | JUnit results for CI test tabs (annotations as properties)                                               |
| `results.json`          | Playwright JSON results                                                                                  |
| `summary.json`          | Framework summary: totals, gate results, every test with outcome, tags, retries, error, a11y/LCP values  |
| `summary.md`            | Markdown summary (also appended to the GitHub Actions job summary)                                       |
| `<run>-summary.xlsx`    | Excel: Summary, Quality Gate, Tests, Failures, By Project, By Tag (colour-coded, filterable)             |
| `<run>-E2E-Report.docx` | Branded Word report, created by `npm run report:word [-- <run>]`                                         |
| `test-results/`         | Raw artifacts of failed tests (trace.zip, screenshots, video, error context)                             |

**Failure evidence.** Every failed UI test keeps a full-page screenshot taken at the moment of failure
(`test-failed-1.png`), a video, a trace and the page snapshot (`error-context.md`); passing tests keep none. API tests
have no browser, so their evidence is the request/response log. The screenshot appears in:

| Report                     | Where                                                                             |
| -------------------------- | --------------------------------------------------------------------------------- |
| HTML report, Allure, JUnit | Attached to the failed test                                                       |
| Excel summary              | **Failures** sheet: Screenshot, Trace and Video paths                             |
| Word report                | Section 5 "Failed tests": the screenshot embedded as a numbered figure (up to 15) |
| Daily execution log        | An `Evidence` line under each `Failed` line                                       |
| Test inventory             | **Failure Evidence** column                                                       |

**Per-test attachments:** `test-log.txt` (the test's redacted log, with its data seed), `browser-console-errors.txt`,
`failed-network-requests.txt`, `a11y-<name>.json`, `web-vitals-<name>.json`.

**Logs** in `results/execution-logs/`:

- **`E2E_Logs_YYYYMMDD.txt`:** the daily execution log. A START block records the run, environment, URLs, suite,
  projects, test count, workers/shard, grep, destructive policy, git commit, host and output folder. An END block
  records totals, every gate rule, failed and flaky tests, artifacts and the outcome (`PASSED` or `FAILED: <reasons>`).
  A START without an END means the process was killed.
- **`framework-YYYYMMDD.jsonl`:** structured framework log (JSON lines, redacted), kept 30 days by default.

**Word report.** Cover page with logo, client, project, environment and result; header and footer with
classification and page numbers; executive summary, quality gate, results by project and tag, failed tests, flaky
tests, slowest tests, accessibility and performance, and execution details. Branding keys in
[config/report-branding.cfg](config/report-branding.cfg): `TITLE`, `CLIENT`, `PROJECT`, `PREPARED_BY`, `AUTHOR`, `LOGO`,
`CLASSIFICATION` (override with `--client`, `--project`, `--author`, `--classification`).

### Test inventory

`npm run report:inventory` lists **every test in the repository without running it**, so you can see what exists,
what each test covers and how it did last time. It writes an Excel workbook and a self-contained HTML file to
`results/inventory/<timestamp>-test-inventory.{xlsx,html}`.

| Sheet / section    | Contents                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test Inventory     | One row per test: Test Case Id (`TC-<APP>-<TYPE>-<NNN>`, e.g. `TC-HEALTH-WEALTH-UI-002`), app, type (Setup, UI, E2E, API, Accessibility, Visual, Unit, Cross-app), area, `file:line`, suite, title, tags, projects/browsers it runs on, test-plan scenario, latest status, **Last Run** (date-time the test last ran) and **Last Run Id**, per-project results, duration, first failure line |
| Summary (+ by App) | Tests per type and per application × status, with pass rate                                                                                                                                                                                                                                                                                                                                  |
| Scenario Coverage  | Each scenario of `tests/plans/*.md` with the number of linked tests, Passing / Failing / Partial / Not run / Not covered, and their Test Case Ids                                                                                                                                                                                                                                            |
| Info               | Generation time, environment, the run the results came from, git branch and commit                                                                                                                                                                                                                                                                                                           |

```powershell
npm run report:inventory                          # Excel + HTML; each test's result from the newest run that included it
npm run report:inventory -- --format html         # excel | html | both
npm run report:inventory -- --run 20261218-1543   # results from one specific run only
npm run report:inventory -- --no-results          # inventory only
npm run report:inventory -- --project chromium    # only tests of a project (repeatable)
```

By default every saved run in `results/runs/` is read and each test takes its status, results and Last Run from the
newest run that included it, so tests left out of a partial run (for example `npm run verify`) still show when they last
ran. Tests that never ran show an empty Last Run and status Not run.

Tests link to plan scenarios with an annotation, `{ annotation: { type: 'scenario', description: 'HW-E1' } }`, which
also appears in the HTML report. Test Case Ids are numbered by file, line and title within each app and type, so they shift
when tests are added or moved; use them for a report, not as permanent keys. `npm run test:list` prints the same
tests to the console and, like any `--list`, never writes run reports.

**Exit status** is nonzero if any test fails (including tests that did not run because a dependency failed), a global
error occurs, or a quality-gate rule fails.

## AI agents, skills and MCP servers

**Playwright test agents** ([.github/agents](.github/agents), generated by `npx playwright init-agents --loop=vscode`):

| Agent                       | What it does                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `playwright-test-planner`   | Explores an app in a real browser from `tests/apps/<app>/e2e/seed.spec.ts` and writes a test plan to `tests/plans/` |
| `playwright-test-generator` | Turns plan scenarios into tests, verifying each step live                                                           |
| `playwright-test-healer`    | Runs failing tests, inspects the page and fixes locators/waits/expectations                                         |

**Copilot skills** ([.github/skills](.github/skills)), started by name in Copilot Chat (Agent mode):

| Skill          | What it does                                                                                   | Changes                                    |
| -------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `/e2e-create`  | Plans and writes UI or API tests from requirements, using the agents and framework conventions | `tests/plans/`, `src/apps/`, `tests/apps/` |
| `/e2e-review`  | Reviews tests for reliability, structure, assertions and security; fixes on request            | Tests (fix mode)                           |
| `/e2e-secrets` | Makes code secret-safe and creates the private secrets file                                    | Code, `~/.pw-secrets`                      |
| `/e2e-gate`    | Adds, changes or reviews quality-gate rules                                                    | `config/quality-gate.json`                 |
| `/e2e-run`     | Configures an environment, preflights, dry-runs; runs only unprotected environments            | `config/environments/`                     |
| `/e2e-analyze` | Triages a run (product/test/environment/flaky), compares runs, creates the Word report         | `results/analysis/`                        |

```text
/e2e-create retirement: member changes their contribution rate and sees the new projection (@regression)
/e2e-review tests/apps/health-wealth fix
/e2e-secrets qa
/e2e-gate prod: smoke must be 100% and required, no flaky tests
/e2e-run qa regression
/e2e-analyze single
/e2e-analyze compare 20261215-1030 20261216-1030
```

**MCP servers** ([.vscode/mcp.json](.vscode/mcp.json)): `playwright-test` (test agents), `playwright` (browser
automation for exploration), `github` (issues, pull requests, Actions logs), `azure` (Key Vault, Playwright
Workspaces, Application Insights). VS Code asks before starting each server; sign in where prompted.

AI services see what you share with them: follow the client's policies before sharing code, data or reports, and
never paste secrets into chat.

## CI/CD

**GitHub Actions** ([.github/workflows/playwright.yml](.github/workflows/playwright.yml)):

1. `quality`: `npm run verify` (typecheck, lint, dead-code check, secret scan, unit tests), Prettier check, `npm audit` (high).
2. `e2e`: 4 shards in the official Playwright container, blob reports. Runs smoke on pull requests, regression on
   `main` and nightly, any environment/suite on demand. Protected environments use GitHub environment approvals as
   the `RUN` confirmation. Secrets come from repository/environment secrets.
3. `report`: merges shards into one report set, applies the quality gate to the combined results, creates the Word
   report and uploads `results/`.

**Azure Pipelines** ([config/ci/azure-pipelines.yml](config/ci/azure-pipelines.yml); select this file as the pipeline's YAML path): quality stage, then the E2E stage in the Playwright
container with secrets from a Key Vault-linked variable group (add approvals to protected groups), JUnit published to
the Tests tab and reports as pipeline artifacts.

**Docker:** `docker compose -f config/docker/docker-compose.yml run --rm e2e` runs the default suite in the same image as CI; secrets are passed through by
name from your shell.

**Azure Playwright Workspaces:** set `PLAYWRIGHT_SERVICE_URL`, sign in with `az login`, and run
`npm run test:azure -- --project=*-chromium` to use cloud browsers with high parallelism.

## Security

**What the framework protects against:**

- **Explicit consent:** protected environments need a typed `RUN` (or `--confirm RUN` / an approved pipeline). Global
  setup enforces it, so calling `playwright test` directly cannot bypass it. Only test systems you are authorized to test.
- **Data safety:** `@destructive` tests never run where `allowDestructive` is `false`.
- **Settings are data:** environment files, the quality gate and report branding are parsed and validated; unknown
  keys are rejected. Nothing in them is executed.
- **No shell injection:** the launcher and report tools start Node and Playwright directly without a shell; the only
  shell use (Allure's `.bat` on Windows) validates the path first.
- **Secrets:** see [Secrets](#secrets).
- **Reports:** spreadsheet cells that start with `=`, `+`, `-` or `@` are written as text.
- **Dependencies:** lockfile installs (`npm ci`), `npm audit` in CI, `engine-strict`.

**What you still need to watch:**

- **Tests are code:** review tests and dependencies from others before running them.
- **Reports contain client data:** traces, screenshots, videos and logs; store and share them like the client's data.
- **Accounts:** use dedicated test accounts with least privilege per environment.

## Development

```powershell
npm run verify        # typecheck + lint + dead-code check + secret scan + framework unit tests
npm run lint:deadcode # unused files, exports and dependencies (knip, config/knip.json)
npm run clean:results # dry run; add -- --yes to delete run folders older than 30 days (newest 10 kept)
npm run format        # Prettier
npm run preflight     # machine and environment check
```

The framework unit tests ([tests/unit](tests/unit)) cover redaction, the quality gate (metrics, scoping, overrides,
schema), environment validation, secrets loading, the artifact sweep, Excel formula safety, branding validation and
the secret scanner, apps and personas, shared client data and the test inventory.

**Bringing an application online:**

1. `npm run new:app -- <app-id> --name "..." --code XY` (already done for the four apps).
2. In `config/environments/<env>.json` set `apps.<app>.baseUrl`, `apiBaseUrl`, `healthPath` and `"enabled": true`.
3. In `tests/data/<env>/<app>.json` set the personas' usernames; put their passwords in the secrets file under the
   names listed in `apps.<app>.requiredSecrets`.
4. Run `npm run pw -- --project=<app>-chromium --headed`, align the locators in `src/apps/<app>/pages/` with the app
   (or let the `playwright-test-healer` agent do it), and change the API client's paths to the app's real endpoints.
5. Add the app's business scenarios to `tests/plans/<app>-test-plan.md` and their tests (`/e2e-create`).
6. Add the app's secrets to CI (`.github/workflows/playwright.yml`, `config/ci/azure-pipelines.yml`,
   `config/docker/docker-compose.yml`).
