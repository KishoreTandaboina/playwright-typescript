---
name: e2e-gate
description: Add, change or review quality-gate rules in config/quality-gate.json
---

# Manage the quality gate

`config/quality-gate.json` is the only gate file. It is checked at the end of every run (and after merging
sharded reports); a failed rule fails the run. Its `_help` block documents every field.

## Inputs

- **Request**: for example `prod: smoke must be 100%, no flaky tests` or `review`.
- **Environment**: rules for one environment go under `environments.<env>`; rules for all go in `common`.

## Steps

1. Read `config/quality-gate.json` and `config/environments/` to see existing rules and environment names.
2. For **review**: list the rules that apply to each environment (common + overrides, with replacements by name),
   and flag weak or risky ones: pass rate below 95, no `@smoke`/`@critical` rule, flaky rate above 10%,
   rules that are always N/A because no test reports the metric, `required` missing on prod smoke.
   Suggest concrete changes. Change nothing unless asked.
3. For **changes**: edit with valid metrics (`pass_rate`, `failed`, `flaky`, `flaky_rate`, `skipped`,
   `duration_p95_ms`, `run_duration_min`, `a11y_violations`, `lcp_p95_ms`), exactly one of `min`/`max`,
   optional `app` (e.g. `health-wealth`), `tag` (`@name`) and `project`. Reuse a common rule's name to override it for one environment.
4. Verify with `npm run test:unit` (the schema is validated) and `npm run preflight -- --offline`.
5. Summarise the rules now in force per environment as a table.

## Rules

- Do not loosen a gate without saying so explicitly in the summary.
- Do not run tests against staging or prod.
