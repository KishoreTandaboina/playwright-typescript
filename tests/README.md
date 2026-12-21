# tests/ – what each folder is for

The tests are organised for **one client with several applications** (Health and Wealth, Retirement Benefits,
Scoping, Surveys). The applications share the client's data but each has its own sign-in, end users and URLs, so
each has its own folder of tests. What the apps share (client data, the health check, framework tests) lives
outside the app folders.

```text
tests/
  apps/                    one folder per application
    health-wealth/
      setup/                 signs every persona of the app in once, saves the sessions
      ui/                    one page at a time
      e2e/                   whole business flows across pages (+ seed.spec.ts for the AI agents)
      api/                   the app's REST API, no browser
      a11y/                  accessibility (WCAG 2.1 AA)
      visual/                pixel comparison against reference images
    retirement/  scoping/  surveys/      same structure
  cross-app/               journeys that span several apps (shared client data)
  setup/                   health.setup.ts: reachability check, run for every app
  unit/                    tests of the framework itself
  data/                    test data per environment (not tests)
    <env>/<app>.json         the app's personas (end users)
    <env>/shared/            client data used by every app
  plans/                   test plans that tests trace back to (not tests)
```

Each kind of test in each app runs as its own Playwright project named `<app>-<kind>` (see
`config/playwright.config.ts`), so you can run "just retirement", "just the API tests of every app", or
"health and wealth on Firefox", and every report shows results per app and per type.

## Folders inside an app (`tests/apps/<app>/`)

| Folder      | What's in it                                                                                                                                 | Why it matters                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **setup/**  | `auth.setup.ts` signs each persona of the app (e.g. `member`, `admin`) in once and saves one session per persona to `results/.auth/`.        | Tests start already signed in as their persona, so they are faster and more stable. Apps and users never share a session.                              |
| **ui/**     | Single-page behaviour: sign-in page, wrong password, and each screen of the app.                                                             | Most defects show up here. Each test checks one page, so a failure points straight at the broken screen.                                               |
| **e2e/**    | Multi-page business flows (e.g. member views their policy, changes a contribution, submits a survey). Also `seed.spec.ts` for the AI agents. | Proves the critical journeys of each app work end to end, the tests that matter most to the business (tagged `@critical`).                             |
| **api/**    | The app's backend API: health, contracts (validated with zod schemas), business operations.                                                  | Fast (no browser), they catch backend and contract breaks before the UI shows them. The same API client also seeds data for UI tests and cleans it up. |
| **a11y/**   | Accessibility scans of the app's key pages, signed out and signed in.                                                                        | Catches problems for screen-reader and keyboard users; accessibility is often a legal requirement for insurers.                                        |
| **visual/** | Screenshots of stable screens compared against reference images in `__snapshots__/`.                                                         | Catches layout and styling breaks that functional tests miss.                                                                                          |

## Shared folders

| Folder                        | What's in it                                                                                                                                                                                                          | Why it matters                                                                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[cross-app/](./cross-app)** | Journeys that involve more than one app, e.g. the member sees the same client in Health and Wealth and in Retirement. Uses `openApp(app, persona)` from `@apps/cross-app.fixture`.                                    | The apps share client data; these tests catch inconsistencies between them that no single-app test can see.                                                            |
| **[setup/](./setup)**         | [health.setup.ts](./setup/health.setup.ts) checks each enabled app's website and API respond (`<app>-health` projects).                                                                                               | If an app is down, its run stops early with one clear message instead of dozens of timeouts. The other apps keep running.                                              |
| **[unit/](./unit)**           | Tests of the framework itself: secret masking, quality gate, environment and app settings, personas and shared data consistency, secrets loading, reports, inventory, failure evidence.                               | Proves the tooling is trustworthy. They need no browser or network, so `npm run verify` and CI run them first.                                                         |
| **[data/](./data)**           | Per environment: `<app>.json` with the app's personas (username, display name, the NAME of the password secret, the client and member they belong to) and `shared/clients.json` with the client, schemes and members. | No hard-coded data in tests, and switching environment switches the data. Shared client data keeps every app checking against the same facts. No passwords, ever.      |
| **[plans/](./plans)**         | `<app>-test-plan.md` per app and `cross-app-test-plan.md`: numbered scenarios with an app code (`HW-E1`, `RET-U2`, `XA-E1`).                                                                                          | Each test links to its scenario with a `scenario` annotation, so `npm run report:inventory` shows coverage per scenario and per app. The AI planner writes plans here. |

## How they run together

```mermaid
flowchart LR
  subgraph app["per app, e.g. health-wealth"]
    H["&lt;app&gt;-health"] --> S["&lt;app&gt;-setup: sign in each persona"]
    S --> UI["&lt;app&gt;-chromium / firefox / webkit / edge / mobile-chrome: ui, e2e, a11y"]
    S --> VIS["&lt;app&gt;-visual"]
    H --> API["&lt;app&gt;-api"]
  end
  S --> X[cross-app]
  U[unit: no dependencies]
  D[(data: personas + shared clients)] -.used by.-> UI & API & X
  P[(plans)] -.traced by.-> UI & API & VIS & X
```

If a setup project fails, the tests that depend on it don't run, and they count as failed in the quality gate. A broken
environment therefore can never produce a passing report.

**Disabled apps:** an app with `"enabled": false` in `config/environments/<env>.json` (no URLs or access yet) keeps
its tests listed, but every test is skipped with the reason. Enable it when the environment is ready.

| To run                                       | Command                                                          |
| -------------------------------------------- | ---------------------------------------------------------------- |
| Every app on Chromium plus API               | `npm test`                                                       |
| One app (every kind)                         | `npm run pw -- --project="retirement-*"`                         |
| One app on Chromium                          | `npm run pw -- --project=retirement-chromium`                    |
| One folder of one app                        | `npm run pw -- tests/apps/surveys/ui --project=surveys-chromium` |
| Some apps through the launcher               | `npm run e2e -- qa smoke --apps health-wealth,retirement`        |
| API / accessibility / visual of every app    | `npm run test:api` / `npm run test:a11y` / `npm run test:visual` |
| Cross-app journeys / framework unit tests    | `npm run test:cross-app` / `npm run test:unit`                   |
| Every test with ids, scenarios, last results | `npm run report:inventory`                                       |

## Adding tests

- **To an existing app:** put the spec in the app's folder for its kind (`tests/apps/<app>/ui|e2e|api|a11y|visual/`),
  import `test` and `expect` from `@apps/<app>/fixture`, pick the persona with `test.use({ persona: '...' })`, tag it
  (`@<app>` plus `@smoke`, `@regression`, ...), and link it to its plan scenario with
  `annotation: { type: 'scenario', description: '<CODE>-<Id>' }`. New page objects go in `src/apps/<app>/pages/` and
  are registered in `src/apps/<app>/fixture.ts`.
- **A new application:** `npm run new:app -- <app-id> --name "Display Name" --code XY` creates the source folder,
  test folders with starter tests, data for every environment, a test plan and the (disabled) app entry in every
  environment file.
- **A journey across apps:** add it to `cross-app/` with `openApp(app, persona)`; register the app's pages in
  `src/apps/cross-app.fixture.ts` if it is not there yet.

See [Writing tests](../README.md#writing-tests) for the conventions.
