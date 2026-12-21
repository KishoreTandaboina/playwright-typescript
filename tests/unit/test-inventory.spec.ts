import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  buildInventory,
  classify,
  combineStatus,
  formatLocal,
  loadPlanScenarios,
  scenarioCoverage,
  type ListedSpec,
} from '@reporting/test-inventory';
import type { TestRecord } from '@reporting/types';

const spec = (file: string, title: string, suitePath: string[], scenario?: string, projects = ['chromium']) =>
  ({
    file,
    title,
    line: 1,
    tags: ['@smoke'],
    suitePath,
    tests: projects.map((projectName) => ({
      projectName,
      annotations: scenario ? [{ type: 'scenario', description: scenario }] : [],
    })),
  }) satisfies ListedSpec & { suitePath: string[] };

const result = (
  file: string,
  suite: string,
  title: string,
  project: string,
  outcome: TestRecord['outcome'],
): TestRecord => ({
  id: `${project}-${title}`,
  project,
  file,
  line: 99,
  suite,
  title,
  tags: [],
  outcome,
  durationMs: 1000,
  retries: 0,
  annotations: [],
  attachments: [],
});

test.describe('test inventory', () => {
  test("numbers tests per type and takes each test's result from the newest run that included it", () => {
    const scenarios = new Map([['L1', { id: 'L1', scenario: 'Sign in', type: 'UI', plan: 'p.md' }]]);
    const rows = buildInventory(
      [
        spec('ui/app/login.spec.ts', 'signs in', ['Login'], 'L1', ['chromium', 'firefox']),
        spec('api/app/x.spec.ts', 'lists', ['API']),
        spec('ui/app/a.spec.ts', 'opens', []),
      ],
      scenarios,
      [
        {
          runId: 'run-new',
          startedAt: '2026-12-18T10:00:00.000Z',
          tests: [
            result('tests/ui/app/login.spec.ts', 'Login', 'signs in', 'chromium', 'passed'),
            result('tests/ui/app/login.spec.ts', 'Login', 'signs in', 'firefox', 'failed'),
          ],
        },
        {
          runId: 'run-old',
          startedAt: '2026-12-17T10:00:00.000Z',
          tests: [
            result('tests/ui/app/login.spec.ts', 'Login', 'signs in', 'chromium', 'passed'),
            result('tests/api/app/x.spec.ts', 'API', 'lists', 'api', 'passed'),
          ],
        },
      ],
    );
    expect(rows.map((r) => [r.testCaseId, r.file])).toEqual([
      ['TC-API-001', 'tests/api/app/x.spec.ts'],
      ['TC-UI-001', 'tests/ui/app/a.spec.ts'],
      ['TC-UI-002', 'tests/ui/app/login.spec.ts'],
    ]);
    const login = rows[2]!;
    expect(login).toMatchObject({
      type: 'UI',
      area: 'app',
      scenario: 'Sign in',
      status: 'Failed',
      projects: ['chromium', 'firefox'],
    });
    expect(login.lastRunId).toBe('run-new');
    // Not in the newest run: its last run is the older one.
    expect(rows[0]).toMatchObject({
      status: 'Passed',
      lastRunId: 'run-old',
      lastRun: formatLocal('2026-12-17T10:00:00.000Z'),
    });
    expect(rows[1]).toMatchObject({ status: 'Not run', lastRun: '', lastRunId: '' });
  });

  test('classifies app, type and area by folder and numbers ids per app and type', () => {
    expect(classify('tests/apps/health-wealth/e2e/claims/submit.spec.ts')).toEqual({
      app: 'health-wealth',
      type: 'E2E',
      code: 'E2E',
      area: 'claims',
    });
    expect(classify('tests/cross-app/shared-client.spec.ts')).toMatchObject({
      app: 'cross-app',
      code: 'XAPP',
    });
    expect(classify('tests/unit/redact.spec.ts')).toMatchObject({ app: '', code: 'UNIT', area: 'redact' });

    const scenarios = new Map([
      ['HW-E1', { id: 'HW-E1', scenario: 'Member home', type: 'E2E', plan: 'p.md' }],
    ]);
    const rows = buildInventory(
      [
        spec('apps/retirement/e2e/home.spec.ts', 'b', []),
        spec('apps/health-wealth/e2e/home.spec.ts', 'a', [], 'HW-E1'),
        spec('apps/health-wealth/ui/sign-in.spec.ts', 'c', []),
        spec('cross-app/x.spec.ts', 'd', []),
      ],
      scenarios,
    );
    expect(rows.map((r) => [r.testCaseId, r.app, r.scenario])).toEqual([
      ['TC-HEALTH-WEALTH-E2E-001', 'health-wealth', 'Member home'],
      ['TC-HEALTH-WEALTH-UI-001', 'health-wealth', ''],
      ['TC-RETIREMENT-E2E-001', 'retirement', ''],
      ['TC-XAPP-001', 'cross-app', ''],
    ]);
  });

  test('combines per-project results: failure beats flaky beats passed', () => {
    expect(combineStatus(['Passed', 'Flaky'])).toBe('Flaky');
    expect(combineStatus(['Flaky', 'Failed'])).toBe('Failed');
    expect(combineStatus([])).toBe('Not run');
  });

  test('reads plan scenarios and reports coverage, including unlinked tests', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plans-'));
    try {
      fs.writeFileSync(
        path.join(dir, 'plan.md'),
        '| # | Scenario | Type |\n|---|---|---|\n| L1 | Sign in | UI |\n| L2 | Sign out | UI |\n| HW-E1 | Home | E2E |\n| Item | Value | x |\n',
      );
      const scenarios = loadPlanScenarios(dir);
      expect([...scenarios.keys()]).toEqual(['L1', 'L2', 'HW-E1']);
      const rows = buildInventory(
        [spec('ui/a/l.spec.ts', 'in', [], 'L1'), spec('unit/u.spec.ts', 'unit', [])],
        scenarios,
      );
      expect(scenarioCoverage(rows, scenarios).map((c) => [c.id, c.tests, c.status])).toEqual([
        ['L1', 1, 'Not run'],
        ['L2', 0, 'Not covered'],
        ['HW-E1', 0, 'Not covered'],
        ['(none)', 1, 'Not covered'],
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
