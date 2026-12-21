import { expect, test } from '@playwright/test';
import { evaluateGate, GateConfigSchema, percentile, rulesFor } from '@reporting/quality-gate';
import type { Outcome, TestRecord } from '@reporting/types';

const rec = (outcome: Outcome, extra: Partial<TestRecord> = {}): TestRecord => ({
  id: Math.random().toString(36),
  project: 'chromium',
  file: 'a.spec.ts',
  line: 1,
  suite: 's',
  title: 't',
  tags: [],
  outcome,
  durationMs: 1000,
  retries: 0,
  annotations: [],
  attachments: [],
  ...extra,
});

test.describe('quality gate', () => {
  test('pass rate counts flaky as passed and ignores skipped', () => {
    const tests = [rec('passed'), rec('flaky'), rec('failed'), rec('skipped')];
    const [result] = evaluateGate(
      [{ name: 'rate', metric: 'pass_rate', min: 60, required: false }],
      tests,
      0,
    );
    expect(result).toMatchObject({ actual: 66.67, status: 'PASS' });
  });

  test('tag and project filters scope a rule', () => {
    const tests = [
      rec('failed', { tags: ['@smoke'] }),
      rec('passed', { tags: ['@smoke'], project: 'api' }),
      rec('failed'),
    ];
    const [smoke, api] = evaluateGate(
      [
        { name: 'smoke', metric: 'failed', tag: '@smoke', max: 0, required: false },
        { name: 'api', metric: 'failed', project: 'api', max: 0, required: false },
      ],
      tests,
      0,
    );
    expect(smoke).toMatchObject({ actual: 1, status: 'FAIL' });
    expect(api).toMatchObject({ actual: 0, status: 'PASS' });
  });

  test('rules with no data are N/A unless required', () => {
    const rules = [
      { name: 'a11y', metric: 'a11y_violations' as const, max: 0, required: false },
      { name: 'smoke ran', metric: 'pass_rate' as const, tag: '@smoke', min: 100, required: true },
    ];
    expect(evaluateGate(rules, [rec('passed')], 0).map((r) => r.status)).toEqual(['N/A', 'FAIL']);
  });

  test('environment rules replace common rules with the same name', () => {
    const config = GateConfigSchema.parse({
      common: [
        { name: 'rate', metric: 'pass_rate', min: 90 },
        { name: 'flaky', metric: 'flaky', max: 5 },
      ],
      environments: {
        prod: { rules: [{ name: 'rate', metric: 'pass_rate', min: 100 }] },
        qa: { use_common: false, rules: [] },
      },
    });
    expect(rulesFor(config, 'prod').map((r) => `${r.name}:${r.min ?? r.max}`)).toEqual([
      'flaky:5',
      'rate:100',
    ]);
    expect(rulesFor(config, 'qa')).toEqual([]);
    expect(rulesFor(config, 'dev')).toHaveLength(2);
  });

  test('rejects rules with both or neither threshold, and unknown keys', () => {
    expect(GateConfigSchema.safeParse({ common: [{ name: 'x', metric: 'failed' }] }).success).toBe(false);
    expect(
      GateConfigSchema.safeParse({ common: [{ name: 'x', metric: 'failed', min: 1, max: 2 }] }).success,
    ).toBe(false);
    expect(
      GateConfigSchema.safeParse({ common: [{ name: 'x', metric: 'failed', max: 0, typo: 1 }] }).success,
    ).toBe(false);
  });

  test('nearest-rank percentile', () => {
    expect(percentile([5, 1, 4, 2, 3], 95)).toBe(5);
    expect(percentile([10, 20, 30, 40], 50)).toBe(20);
    expect(percentile([], 95)).toBeNull();
  });
});
