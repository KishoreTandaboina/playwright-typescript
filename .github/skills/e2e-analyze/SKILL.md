---
name: e2e-analyze
description: Analyze a test run (or compare two), triage failures and flaky tests, and produce the branded Word report
---

# Analyze a run and report

## Inputs

- `single [run]` (default: latest run), `compare <run A> <run B>`, or `flaky [days]`.
  A run is a run id, part of one (for example `20261215-1030`), or a folder under `results/runs/`.

## Steps

1. **Load.** Read `results/runs/<run>/summary.json` (totals, gate results, every test with outcome, error,
   retries, tags, a11y and LCP values). Use `results/latest-run.json` for the latest run. For `flaky`, read every
   `summary.json` in the period from `results/runs/`.
2. **Triage each failed test** by reading its error and, if needed, `test-results/**/error-context.md` and
   attachments (`test-log.txt`, `browser-console-errors.txt`, `failed-network-requests.txt`). Classify:
   - **Product defect** – the application behaves differently from the expectation.
   - **Test defect** – wrong locator, stale expectation or data assumption. Propose the fix (or use the
     `playwright-test-healer` agent when asked to fix).
   - **Environment** – outage, 5xx, timeouts on every test, expired credentials.
   - **Flaky** – passed on retry: name the likely race and the web-first assertion that removes it.
   - **Did not run** – a dependency (health or sign-in setup) failed: fix that first.
     Group failures with the same root cause.
3. **Compare** (for `compare`): check the runs are comparable (environment, projects, test count), then list
   new failures, fixed tests, new flaky tests, pass-rate and duration changes, gate changes.
4. **Write** `results/analysis/Analysis_<mode>_<YYYYMMDD_HHMMSS>_<run>.md`: executive summary, gate table,
   failures by root cause with evidence and recommended owner, flaky tests, slowest tests, accessibility and
   performance findings, and next actions.
5. **Word report.** Run `npm run report:word -- <run>`. It creates `<run>-E2E-Report.docx` in the run folder,
   branded from `config/report-branding.cfg`. Mention the Excel summary and HTML report paths too.

## Rules

- Evidence only: quote error lines, do not guess. Mark uncertain causes as hypotheses.
- Reports can contain client data: do not paste response bodies or personal data into chat or the analysis.
