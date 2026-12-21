import writeXlsxFile, { type Cell, type Row, type Sheet } from 'write-excel-file/node';
import type { RunSummary, TestRecord } from './types';

/**
 * Text that a spreadsheet could run as a formula is written with a leading apostrophe: anything starting with '=',
 * or starting with + - @ tab CR and containing a call or reference ('(' or '!'). Plain values such as '@smoke' or '-'
 * are kept as they are.
 */
export function safeCell(value: unknown): string | number | boolean | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return /^=/.test(text) || /^[+\-@\t\r][\s\S]*[(!]/.test(text) ? `'${text}` : text;
}

const FILL: Record<string, string> = {
  passed: '#C6EFCE',
  flaky: '#FFEB9C',
  failed: '#FFC7CE',
  skipped: '#EDEDED',
  PASS: '#C6EFCE',
  FAIL: '#FFC7CE',
  'N/A': '#EDEDED',
  PASSED: '#C6EFCE',
  FAILED: '#FFC7CE',
  SKIPPED: '#EDEDED',
};

function toCell(value: unknown, colour: boolean): Cell {
  const v = safeCell(value);
  if (v === null) return null;
  const backgroundColor = colour && typeof v === 'string' ? FILL[v] : undefined;
  if (typeof v === 'number') return { value: v, type: Number };
  if (typeof v === 'boolean') return { value: v, type: Boolean };
  return { value: v, type: String, wrap: v.length > 60, ...(backgroundColor ? { backgroundColor } : {}) };
}

function sheet(
  name: string,
  headers: string[],
  rows: unknown[][],
  widths: number[],
  statusColumn?: number,
): Sheet<Buffer> {
  const header: Row = headers.map((h) => ({
    value: h,
    type: String,
    fontWeight: 'bold',
    textColor: '#FFFFFF',
    backgroundColor: '#1F4E79',
  }));
  const data: Row[] = rows.map((row) => row.map((v, i) => toCell(v, i === statusColumn)));
  return {
    sheet: name,
    data: [header, ...data],
    columns: widths.map((width) => ({ width })),
    stickyRowsCount: 1,
    ...(rows.length
      ? { autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } } }
      : {}),
  };
}

function groupBy(tests: TestRecord[], key: (t: TestRecord) => string[]): unknown[][] {
  const groups = new Map<string, TestRecord[]>();
  for (const t of tests) for (const k of key(t)) groups.set(k, [...(groups.get(k) ?? []), t]);
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, list]) => {
      const n = (o: string) => list.filter((t) => t.outcome === o).length;
      const executed = list.length - n('skipped');
      const rate = executed ? Math.round(((n('passed') + n('flaky')) / executed) * 10000) / 100 : null;
      return [name, list.length, n('passed'), n('failed'), n('flaky'), n('skipped'), rate];
    });
}

/** One line per application: "health-wealth (enabled) https://... | https://api...". */
export const appsText = (summary: RunSummary) =>
  (summary.apps ?? [])
    .map(
      (a) =>
        `${a.id} (${a.enabled ? 'enabled' : 'disabled'}) ${a.baseUrl}${a.apiBaseUrl ? ` | ${a.apiBaseUrl}` : ''}`,
    )
    .join('\n') || 'none';

const testName = (r: TestRecord) => (r.suite ? `${r.suite} > ${r.title}` : r.title);

export async function writeExcelReport(summary: RunSummary, file: string): Promise<void> {
  const t = summary.totals;
  const groupHeader = ['Name', 'Total', 'Passed', 'Failed', 'Flaky', 'Skipped', 'Pass rate %'];
  const groupWidths = [24, 8, 8, 8, 8, 8, 12];
  const sheets: Array<Sheet<Buffer>> = [
    sheet(
      'Summary',
      ['Item', 'Value'],
      [
        ['Run id', summary.runId],
        ['Outcome', summary.outcome],
        ['Quality gate', summary.gate.status],
        ['Environment', summary.environment],
        ['Applications', appsText(summary)],
        ['Suite', summary.suite ?? ''],
        ['Started', summary.startedAt],
        ['Finished', summary.finishedAt],
        ['Duration (min)', Math.round(summary.durationMs / 600) / 100],
        ['Total tests', t.total],
        ['Passed', t.passed],
        ['Failed', t.failed],
        ['Flaky', t.flaky],
        ['Skipped', t.skipped],
        ['Pass rate %', t.passRate],
        ['Projects', summary.projects.join(', ')],
        ['Workers', summary.workers],
        ['Git commit', summary.git.commit ?? ''],
        ['Git branch', summary.git.branch ?? ''],
        ['Failure reasons', summary.failureReasons.join('; ')],
      ],
      [22, 90],
      1,
    ),
    sheet(
      'Quality Gate',
      ['Rule', 'Metric', 'Scope', 'Threshold', 'Actual', 'Status'],
      summary.gate.results.map((r) => [
        r.name,
        r.metric,
        r.filter,
        r.threshold,
        r.actual ?? 'no data',
        r.status,
      ]),
      [36, 20, 24, 14, 12, 10],
      5,
    ),
    sheet(
      'Tests',
      [
        'App',
        'Project',
        'File',
        'Suite',
        'Test',
        'Tags',
        'Outcome',
        'Duration (s)',
        'Retries',
        'A11y violations',
        'LCP (ms)',
        'Error',
      ],
      summary.tests.map((r) => [
        r.app ?? '',
        r.project,
        `${r.file}:${r.line}`,
        r.suite,
        r.title,
        r.tags.join(' '),
        r.outcome,
        Math.round(r.durationMs / 10) / 100,
        r.retries,
        r.a11yViolations ?? '',
        r.lcpMs ?? '',
        (r.error ?? '').slice(0, 1000),
      ]),
      [16, 22, 36, 28, 48, 22, 10, 12, 8, 14, 10, 80],
      6,
    ),
    sheet(
      'Failures',
      ['Project', 'Test', 'Outcome', 'Retries', 'Error', 'Screenshot', 'Trace', 'Video'],
      summary.tests
        .filter((r) => r.outcome === 'failed' || r.outcome === 'flaky')
        .map((r) => [
          r.project,
          testName(r),
          r.outcome,
          r.retries,
          (r.error ?? '').slice(0, 4000),
          r.evidence?.screenshot ?? '',
          r.evidence?.trace ?? '',
          r.evidence?.video ?? '',
        ]),
      [14, 60, 10, 8, 100, 60, 60, 60],
      2,
    ),
    sheet(
      'By App',
      groupHeader,
      groupBy(summary.tests, (r) => [r.app || '(framework)']),
      groupWidths,
    ),
    sheet(
      'By Project',
      groupHeader,
      groupBy(summary.tests, (r) => [r.project]),
      groupWidths,
    ),
    sheet(
      'By Tag',
      groupHeader,
      groupBy(summary.tests, (r) => (r.tags.length ? r.tags : ['(untagged)'])),
      groupWidths,
    ),
  ];
  await writeXlsxFile(sheets).toFile(file);
}
