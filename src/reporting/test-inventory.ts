import fs from 'node:fs';
import path from 'node:path';
import { evidenceText } from './evidence';
import type { RunSummary, TestRecord } from './types';

/** Shape of `playwright test --list --reporter=json` (the parts used here). */
export interface ListedSpec {
  title: string;
  file: string;
  line: number;
  tags: string[];
  tests: Array<{ projectName: string; annotations: Array<{ type: string; description?: string }> }>;
}
export interface ListedSuite {
  title: string;
  specs?: ListedSpec[];
  suites?: ListedSuite[];
}

export interface PlanScenario {
  id: string;
  scenario: string;
  type: string;
  plan: string;
}

export type InventoryStatus = 'Passed' | 'Failed' | 'Flaky' | 'Skipped' | 'Not run';

export interface InventoryRow {
  testCaseId: string;
  /** Application id (tests/apps/<app>), 'cross-app', or empty for framework tests. */
  app: string;
  type: string;
  area: string;
  file: string;
  line: number;
  suite: string;
  title: string;
  tags: string[];
  projects: string[];
  scenarioId: string;
  scenario: string;
  status: InventoryStatus;
  /** When the test last ran (local time, YYYY-MM-DD HH:MM:SS) and in which run; empty if never run. */
  lastRun: string;
  lastRunId: string;
  /** Per project result of the latest run, e.g. "chromium: passed". */
  results: string[];
  durationMs: number | null;
  error: string;
  /** Screenshot (and other evidence) of the failure in that run. */
  evidence: string;
}

const TYPES: Array<[folder: string, type: string, code: string]> = [
  ['setup', 'Setup', 'SETUP'],
  ['ui', 'UI', 'UI'],
  ['e2e', 'E2E', 'E2E'],
  ['api', 'API', 'API'],
  ['a11y', 'Accessibility', 'A11Y'],
  ['visual', 'Visual', 'VIS'],
  ['unit', 'Unit (framework)', 'UNIT'],
  ['cross-app', 'Cross-app', 'XAPP'],
];

/**
 * Classifies a test by the repository's folder convention: tests/apps/<app>/<type>/[<area>/]x.spec.ts,
 * tests/cross-app/x.spec.ts and tests/<type>/x.spec.ts (framework tests).
 */
export function classify(file: string): { app: string; type: string; code: string; area: string } {
  const parts = file
    .replace(/\\/g, '/')
    .replace(/^tests\//, '')
    .split('/');
  const isApp = parts[0] === 'apps';
  const app = isApp ? (parts[1] ?? '') : parts[0] === 'cross-app' ? 'cross-app' : '';
  const rest = isApp ? parts.slice(2) : parts;
  const match = TYPES.find(([f]) => f === rest[0]);
  const area = rest.length > 2 ? (rest[1] ?? '') : (path.basename(file).split('.')[0] ?? '');
  return { app, area, ...(match ? { type: match[1], code: match[2] } : { type: 'Other', code: 'OTHER' }) };
}

/** Flattens the JSON list output to one entry per test (a test runs once per project it belongs to). */
export function flattenListing(suites: ListedSuite[]): Array<ListedSpec & { suitePath: string[] }> {
  const out: Array<ListedSpec & { suitePath: string[] }> = [];
  const walk = (suite: ListedSuite, suitePath: string[]) => {
    for (const spec of suite.specs ?? []) out.push({ ...spec, suitePath });
    for (const child of suite.suites ?? [])
      walk(child, /\.ts$/.test(child.title) ? suitePath : [...suitePath, child.title]);
  };
  for (const s of suites) walk(s, []);
  return out;
}

/** Scenario ids: L1, or with an app code so they are unique across apps: HW-E1, RET-U2. */
const SCENARIO_ID = /^([A-Z]{2,6}-)?[A-Z]{1,3}\d{1,3}$/;

/** Reads scenario rows (`| L1 | Scenario | Type | … |`) from the test plans in tests/plans/*.md. */
export function loadPlanScenarios(plansDir: string): Map<string, PlanScenario> {
  const scenarios = new Map<string, PlanScenario>();
  if (!fs.existsSync(plansDir)) return scenarios;
  for (const file of fs.readdirSync(plansDir).filter((f) => f.endsWith('.md'))) {
    for (const line of fs.readFileSync(path.join(plansDir, file), 'utf8').split(/\r?\n/)) {
      const cells = line.split('|').map((c) => c.trim());
      if (cells.length >= 5 && SCENARIO_ID.test(cells[1] ?? '')) {
        scenarios.set(cells[1] as string, {
          id: cells[1] as string,
          scenario: cells[2] ?? '',
          type: cells[3] ?? '',
          plan: file,
        });
      }
    }
  }
  return scenarios;
}

const toStatus = (o: TestRecord['outcome']): InventoryStatus =>
  (({ passed: 'Passed', failed: 'Failed', flaky: 'Flaky', skipped: 'Skipped' }) as const)[o];

/** One status for a test that runs in several projects: any failure wins, then flaky, then passed. */
export function combineStatus(statuses: InventoryStatus[]): InventoryStatus {
  for (const s of ['Failed', 'Flaky', 'Passed', 'Skipped'] as const) if (statuses.includes(s)) return s;
  return 'Not run';
}

export type RunResults = Pick<RunSummary, 'runId' | 'startedAt' | 'tests'>;

/** Local date-time as YYYY-MM-DD HH:MM:SS. */
export function formatLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/**
 * Builds the inventory: every test in the repository with a Test Case Id, type, scenario and its latest result.
 * For each test the newest run that included it is used, so a test left out of the most recent run still shows when
 * and how it last ran. Ids are `TC-[<APP>-]<TYPE>-<NNN>`, numbered by file, line and title within each app and type.
 */
export function buildInventory(
  listing: Array<ListedSpec & { suitePath: string[] }>,
  scenarios: Map<string, PlanScenario>,
  runs: RunResults[] = [],
): InventoryRow[] {
  const latest = new Map<string, { run: RunResults; records: TestRecord[] }>();
  for (const run of [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt))) {
    const inRun = new Map<string, TestRecord[]>();
    for (const t of run.tests) {
      // File + describe path + title survives edits that move tests to other lines.
      const key = `${t.file}|${t.suite}|${t.title}`;
      inRun.set(key, [...(inRun.get(key) ?? []), t]);
    }
    for (const [key, records] of inRun) if (!latest.has(key)) latest.set(key, { run, records });
  }

  const rows = listing.map((spec) => {
    const file = `tests/${spec.file.replace(/\\/g, '/')}`;
    const { app, type, code: typeCode, area } = classify(file);
    // Ids are numbered per app and type: TC-HEALTH-WEALTH-UI-001; framework and cross-app tests: TC-UNIT-001.
    const code = app && app !== 'cross-app' ? `${app.toUpperCase()}-${typeCode}` : typeCode;
    const scenarioId =
      spec.tests.flatMap((t) => t.annotations).find((a) => a.type === 'scenario')?.description ?? '';
    const last = latest.get(`${file}|${spec.suitePath.join(' > ')}|${spec.title}`);
    const runs = last?.records ?? [];
    const failed = runs.find((r) => r.outcome === 'failed' || r.outcome === 'flaky');
    const started =
      runs
        .map((r) => r.startedAt)
        .filter((s): s is string => !!s)
        .sort()[0] ?? last?.run.startedAt;
    return {
      code,
      row: {
        testCaseId: '',
        app,
        type,
        area,
        file,
        line: spec.line,
        suite: spec.suitePath.join(' > '),
        title: spec.title,
        tags: spec.tags.map((t) => (t.startsWith('@') ? t : `@${t}`)),
        projects: [...new Set(spec.tests.map((t) => t.projectName))],
        scenarioId,
        scenario:
          scenarios.get(scenarioId)?.scenario ?? (type.startsWith('Unit') ? 'Framework self-test' : ''),
        status: combineStatus(runs.map((r) => toStatus(r.outcome))),
        lastRun: started ? formatLocal(started) : '',
        lastRunId: last?.run.runId ?? '',
        results: runs.map((r) => `${r.project}: ${r.outcome}`),
        durationMs: runs.length ? Math.max(...runs.map((r) => r.durationMs)) : null,
        error: (failed?.error ?? '').split('\n')[0]?.slice(0, 300) ?? '',
        evidence: evidenceText(failed?.evidence),
      } satisfies InventoryRow,
    };
  });

  rows.sort(
    (a, b) =>
      a.code.localeCompare(b.code) ||
      a.row.file.localeCompare(b.row.file) ||
      a.row.line - b.row.line ||
      a.row.title.localeCompare(b.row.title),
  );
  const counters = new Map<string, number>();
  for (const { code, row } of rows) {
    const n = (counters.get(code) ?? 0) + 1;
    counters.set(code, n);
    row.testCaseId = `TC-${code}-${String(n).padStart(3, '0')}`;
  }
  return rows.map((r) => r.row);
}

export interface ScenarioCoverage {
  id: string;
  scenario: string;
  type: string;
  tests: number;
  status: 'Passing' | 'Failing' | 'Partial' | 'Not run' | 'Not covered';
  testCaseIds: string[];
}

/** Per plan scenario: how many tests cover it and whether they pass. Tests without a scenario are listed last. */
export function scenarioCoverage(
  rows: InventoryRow[],
  scenarios: Map<string, PlanScenario>,
): ScenarioCoverage[] {
  const coverage: ScenarioCoverage[] = [...scenarios.values()].map((s) => {
    const linked = rows.filter((r) => r.scenarioId === s.id);
    const statuses = linked.map((r) => r.status);
    let status: ScenarioCoverage['status'];
    if (!linked.length) status = 'Not covered';
    else if (statuses.every((x) => x === 'Not run')) status = 'Not run';
    else if (statuses.includes('Failed')) status = 'Failing';
    else if (statuses.every((x) => x === 'Passed' || x === 'Flaky')) status = 'Passing';
    else status = 'Partial';
    return {
      id: s.id,
      scenario: s.scenario,
      type: s.type,
      tests: linked.length,
      status,
      testCaseIds: linked.map((r) => r.testCaseId),
    };
  });
  const unlinked = rows.filter((r) => !r.scenarioId || !scenarios.has(r.scenarioId));
  if (unlinked.length) {
    coverage.push({
      id: '(none)',
      scenario: 'Tests not linked to a plan scenario (framework unit tests, agent seed)',
      type: '',
      tests: unlinked.length,
      status: 'Not covered',
      testCaseIds: unlinked.map((r) => r.testCaseId),
    });
  }
  return coverage;
}
