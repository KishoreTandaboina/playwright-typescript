# Cross-application journeys – test plan

Journeys that involve more than one of the client's applications (shared client and member data). Tests are in
`tests/cross-app/` and use `openApp(app, persona)` from `@apps/cross-app.fixture`.

| Id    | Scenario                                                           | Type | Priority | Persona | Automated in                          |
| ----- | ------------------------------------------------------------------ | ---- | -------- | ------- | ------------------------------------- |
| XA-E1 | Member sees the same client in health and wealth and in retirement | E2E  | High     | member  | tests/cross-app/shared-client.spec.ts |

Ideas for further journeys: a scoping decision appears in retirement; a survey invitation reaches the members of the
client's health scheme; a member's address change in one app is shown in the others.
