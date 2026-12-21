# Health and Wealth – test plan

Scenarios for Health and Wealth. Each automated test links to its scenario with
`annotation: { type: 'scenario', description: '<Id>' }`; `npm run report:inventory` shows the coverage.
Scenario ids start with the app code **HW** so they are unique across the client's applications.

| Id    | Scenario                                                | Type          | Priority | Persona    | Automated in                                           |
| ----- | ------------------------------------------------------- | ------------- | -------- | ---------- | ------------------------------------------------------ |
| HW-U1 | Sign-in page asks for username and password             | UI            | High     | signed out | tests/apps/health-wealth/ui/sign-in.spec.ts            |
| HW-U2 | Wrong password is rejected with an error and no session | UI            | High     | signed out | tests/apps/health-wealth/ui/sign-in.spec.ts            |
| HW-E1 | member sees their own name and client after sign-in     | E2E           | Critical | member     | tests/apps/health-wealth/e2e/member-home.spec.ts       |
| HW-E2 | Home page loads within the performance budget           | Performance   | Medium   | member     | tests/apps/health-wealth/e2e/member-home.spec.ts       |
| HW-E3 | admin lands on the home page with their own session     | E2E           | High     | admin      | tests/apps/health-wealth/e2e/member-home.spec.ts       |
| HW-A1 | API health endpoint reports the service is up           | API           | High     | none       | tests/apps/health-wealth/api/health.spec.ts            |
| HW-X1 | Sign-in page has no blocking accessibility violations   | Accessibility | High     | signed out | tests/apps/health-wealth/a11y/home.a11y.spec.ts        |
| HW-X2 | Home page has no blocking accessibility violations      | Accessibility | High     | member     | tests/apps/health-wealth/a11y/home.a11y.spec.ts        |
| HW-V1 | Sign-in page matches the visual baseline                | Visual        | Low      | signed out | tests/apps/health-wealth/visual/sign-in.visual.spec.ts |

Add the app's business scenarios below (for example: view policy, change contribution, submit a survey), each with
the next free id (HW-E4, HW-U3, ...).
