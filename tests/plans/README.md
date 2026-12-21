# Test plans

One plan per application (`<app>-test-plan.md`, created by `npm run new:app` and extended by the
`playwright-test-planner` agent or `/e2e-create`), plus `cross-app-test-plan.md` for journeys across apps.

Each plan lists numbered scenarios in a table whose first column is the scenario id. Ids start with the app's code so
they are unique across the client's applications: `HW-E1` (Health and Wealth), `RET-U2` (Retirement Benefits),
`SCO-A1` (Scoping), `SUR-X1` (Surveys), `XA-E1` (cross-app). The letter after the code is the kind: `U` UI, `E` E2E,
`A` API, `X` accessibility, `V` visual.

Tests link to their scenario with `annotation: { type: 'scenario', description: 'HW-E1' }`, and
`npm run report:inventory` shows which scenarios are covered and how their tests last ran.

The AI agents start from the app's seed test, `tests/apps/<app>/e2e/seed.spec.ts`, which opens the app signed in as
its first persona. The `playwright-test-generator` agent turns scenarios into tests.
