# Retirement Benefits – test plan

Scenarios for Retirement Benefits. Each automated test links to its scenario with
`annotation: { type: 'scenario', description: '<Id>' }`; `npm run report:inventory` shows the coverage.
Scenario ids start with the app code **RET** so they are unique across the client's applications.

| Id     | Scenario                                                | Type          | Priority | Persona    | Automated in                                        |
| ------ | ------------------------------------------------------- | ------------- | -------- | ---------- | --------------------------------------------------- |
| RET-U1 | Sign-in page asks for username and password             | UI            | High     | signed out | tests/apps/retirement/ui/sign-in.spec.ts            |
| RET-U2 | Wrong password is rejected with an error and no session | UI            | High     | signed out | tests/apps/retirement/ui/sign-in.spec.ts            |
| RET-E1 | member sees their own name and client after sign-in     | E2E           | Critical | member     | tests/apps/retirement/e2e/member-home.spec.ts       |
| RET-E2 | Home page loads within the performance budget           | Performance   | Medium   | member     | tests/apps/retirement/e2e/member-home.spec.ts       |
| RET-E3 | admin lands on the home page with their own session     | E2E           | High     | admin      | tests/apps/retirement/e2e/member-home.spec.ts       |
| RET-A1 | API health endpoint reports the service is up           | API           | High     | none       | tests/apps/retirement/api/health.spec.ts            |
| RET-X1 | Sign-in page has no blocking accessibility violations   | Accessibility | High     | signed out | tests/apps/retirement/a11y/home.a11y.spec.ts        |
| RET-X2 | Home page has no blocking accessibility violations      | Accessibility | High     | member     | tests/apps/retirement/a11y/home.a11y.spec.ts        |
| RET-V1 | Sign-in page matches the visual baseline                | Visual        | Low      | signed out | tests/apps/retirement/visual/sign-in.visual.spec.ts |

Add the app's business scenarios below (for example: view policy, change contribution, submit a survey), each with
the next free id (RET-E4, RET-U3, ...).
