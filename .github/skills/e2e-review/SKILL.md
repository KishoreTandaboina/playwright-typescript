---
name: e2e-review
description: Review tests and page objects for reliability, maintainability and security issues, and fix them on request
---

# Review tests

## Inputs

- **Scope**: files or folders (default: changed files, else `tests/` and `src/base/pages/`).
- **Mode**: `review` (default, report only) or `fix`.

## Checklist

- **Reliability**: `waitForTimeout`, `networkidle`, `force: true`, non-web-first assertions
  (`expect(await x.isVisible())`), `page.$`, XPath/layout-bound CSS, shared mutable state between tests,
  order dependence, data that collides when tests run in parallel, missing `await`.
- **Structure**: selectors in tests instead of page objects, assertions inside page objects, `new XPage(page)` in
  specs instead of fixtures, relative `../../src` imports instead of aliases, tests importing from `@playwright/test`
  instead of `@apps/<app>/fixture` / `@fixtures`, UI set-up that should be seeded through an API, data not cleaned up, more than one behaviour per test, missing or wrong tags, missing `@destructive` on tests that
  change data, unclear titles.
- **Assertions**: tests without assertions, assertions that cannot fail, overly broad text matches.
- **Security**: literal secrets, `fill()` on password fields, secrets in titles/logs, logging response bodies.
- **API**: no `expectStatus`, no schema validation, retries on non-idempotent calls.

## Steps

1. Run `npm run lint` and `npm run scan:secrets`; include their findings.
2. Read the scoped files against the checklist. Report findings as a table: file:line, category, issue, fix.
3. In `fix` mode, make the fixes, then run `npm run verify` and the affected tests with `--repeat-each=3`.
