import fs from 'node:fs';
import { z } from 'zod';
import type { GateResult, TestRecord } from './types';

const METRICS = [
  'pass_rate',
  'failed',
  'flaky',
  'flaky_rate',
  'skipped',
  'duration_p95_ms',
  'run_duration_min',
  'a11y_violations',
  'lcp_p95_ms',
] as const;

const RuleSchema = z
  .strictObject({
    name: z.string().min(1),
    metric: z.enum(METRICS),
    tag: z
      .string()
      .regex(/^@[\w-]+$/)
      .optional(),
    project: z.string().optional(),
    /** Only tests of one application (tests/apps/<app>), e.g. health-wealth; 'cross-app' for cross-app journeys. */
    app: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    required: z.boolean().default(false),
  })
  .refine((r) => (r.min === undefined) !== (r.max === undefined), {
    message: 'set exactly one of min or max',
  });

export const GateConfigSchema = z.strictObject({
  _help: z.array(z.string()).optional(),
  common: z.array(RuleSchema).default([]),
  environments: z
    .record(
      z.string(),
      z.strictObject({ use_common: z.boolean().default(true), rules: z.array(RuleSchema).default([]) }),
    )
    .default({}),
});

export type GateRule = z.infer<typeof RuleSchema>;
export type GateConfig = z.infer<typeof GateConfigSchema>;

export function loadGateConfig(file: string): GateConfig {
  const parsed = GateConfigSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (!parsed.success) {
    throw new Error(
      `Invalid ${file}:\n${parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')}`,
    );
  }
  return parsed.data;
}

/** Common rules plus the environment's rules; an environment rule replaces a common rule with the same name. */
export function rulesFor(config: GateConfig, envName: string): GateRule[] {
  const envSection = config.environments[envName];
  const envRules = envSection?.rules ?? [];
  const common = envSection?.use_common === false ? [] : config.common;
  const overridden = new Set(envRules.map((r) => r.name));
  return [...common.filter((r) => !overridden.has(r.name)), ...envRules];
}

/** Nearest-rank percentile. */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1] ?? null;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function computeMetric(
  metric: GateRule['metric'],
  tests: TestRecord[],
  runDurationMs: number,
): number | null {
  const executed = tests.filter((t) => t.outcome !== 'skipped');
  const count = (o: TestRecord['outcome']) => tests.filter((t) => t.outcome === o).length;
  switch (metric) {
    case 'pass_rate':
      return executed.length ? round(((count('passed') + count('flaky')) / executed.length) * 100) : null;
    case 'failed':
      return tests.length ? count('failed') : null;
    case 'flaky':
      return tests.length ? count('flaky') : null;
    case 'flaky_rate':
      return executed.length ? round((count('flaky') / executed.length) * 100) : null;
    case 'skipped':
      return tests.length ? count('skipped') : null;
    case 'duration_p95_ms':
      return percentile(
        executed.map((t) => t.durationMs),
        95,
      );
    case 'run_duration_min':
      return round(runDurationMs / 60_000);
    case 'a11y_violations': {
      const reported = tests.filter((t) => t.a11yViolations !== undefined);
      return reported.length ? reported.reduce((sum, t) => sum + (t.a11yViolations ?? 0), 0) : null;
    }
    case 'lcp_p95_ms':
      return percentile(
        tests.filter((t) => t.lcpMs !== undefined).map((t) => t.lcpMs as number),
        95,
      );
  }
}

export function evaluateGate(rules: GateRule[], tests: TestRecord[], runDurationMs: number): GateResult[] {
  return rules.map((rule) => {
    const scoped = tests.filter(
      (t) =>
        (!rule.tag || t.tags.includes(rule.tag)) &&
        (!rule.project || t.project === rule.project) &&
        (!rule.app || t.app === rule.app),
    );
    const actual =
      rule.metric === 'run_duration_min'
        ? computeMetric(rule.metric, tests, runDurationMs)
        : computeMetric(rule.metric, scoped, runDurationMs);
    const threshold = rule.max !== undefined ? `<= ${rule.max}` : `>= ${rule.min}`;
    const filter =
      [rule.app && `app=${rule.app}`, rule.tag, rule.project && `project=${rule.project}`]
        .filter(Boolean)
        .join(' ') || 'all tests';
    let status: GateResult['status'];
    if (actual === null) status = rule.required ? 'FAIL' : 'N/A';
    else if (rule.max !== undefined) status = actual <= rule.max ? 'PASS' : 'FAIL';
    else status = actual >= (rule.min as number) ? 'PASS' : 'FAIL';
    return { name: rule.name, metric: rule.metric, filter, threshold, actual, status };
  });
}
