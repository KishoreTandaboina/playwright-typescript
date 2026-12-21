import writeXlsxFile, { type Cell, type Row, type Sheet } from 'write-excel-file/node';
import { safeCell } from './excel-report';
import type { InventoryRow, ScenarioCoverage } from './test-inventory';

export interface InventoryMeta {
  generatedAt: string;
  environment: string;
  /** Applications of the environment with their state, e.g. "health-wealth (enabled) https://...". */
  apps: string[];
  run: string;
  git: string;
}

const FILL: Record<string, string> = {
  Passed: '#C6EFCE',
  Passing: '#C6EFCE',
  Failed: '#FFC7CE',
  Failing: '#FFC7CE',
  Flaky: '#FFEB9C',
  Partial: '#FFEB9C',
  Skipped: '#EDEDED',
  'Not run': '#EDEDED',
  'Not covered': '#F8CBAD',
};

export const INVENTORY_COLUMNS = [
  'Test Case Id',
  'App',
  'Type',
  'Area',
  'Test File',
  'Suite',
  'Test Case',
  'Tags',
  'Projects / Browsers',
  'Scenario Id',
  'Scenario',
  'Latest Status',
  'Last Run',
  'Last Run Id',
  'Latest Results',
  'Duration (s)',
  'Failure',
  'Failure Evidence',
] as const;

export function inventoryCells(r: InventoryRow): Array<string | number> {
  return [
    r.testCaseId,
    r.app,
    r.type,
    r.area,
    `${r.file}:${r.line}`,
    r.suite,
    r.title,
    r.tags.join(' '),
    r.projects.join(', '),
    r.scenarioId,
    r.scenario,
    r.status,
    r.lastRun,
    r.lastRunId,
    r.results.join('; '),
    r.durationMs === null ? '' : Math.round(r.durationMs / 10) / 100,
    r.error,
    r.evidence,
  ];
}

/** Counts per type (or per app) and status, plus a total row. */
export function summaryRows(
  rows: InventoryRow[],
  by: 'type' | 'app' = 'type',
): Array<Array<string | number>> {
  const statuses = ['Passed', 'Failed', 'Flaky', 'Skipped', 'Not run'] as const;
  const key = (r: InventoryRow) => (by === 'app' ? r.app || '(framework)' : r.type);
  const types = [...new Set(rows.map(key))];
  const line = (label: string, list: InventoryRow[]) => {
    const executed = list.filter((r) => r.status !== 'Not run' && r.status !== 'Skipped').length;
    const passed = list.filter((r) => r.status === 'Passed' || r.status === 'Flaky').length;
    return [
      label,
      list.length,
      ...statuses.map((s) => list.filter((r) => r.status === s).length),
      executed ? `${Math.round((passed / executed) * 1000) / 10}%` : '-',
    ];
  };
  return [
    ...types.map((t) =>
      line(
        t,
        rows.filter((r) => key(r) === t),
      ),
    ),
    line('Total', rows),
  ];
}
export const SUMMARY_COLUMNS = [
  'Type / App',
  'Tests',
  'Passed',
  'Failed',
  'Flaky',
  'Skipped',
  'Not run',
  'Pass rate',
];

const toCell = (value: unknown, colour = false): Cell => {
  const v = safeCell(value);
  if (v === null) return null;
  if (typeof v === 'number') return { value: v, type: Number };
  if (typeof v === 'boolean') return { value: v, type: Boolean };
  const fill = colour ? FILL[v] : undefined;
  return { value: v, type: String, wrap: v.length > 60, ...(fill ? { backgroundColor: fill } : {}) };
};

function sheet(
  name: string,
  headers: readonly string[],
  rows: unknown[][],
  widths: number[],
  statusCol?: number,
): Sheet<Buffer> {
  const header: Row = headers.map((h) => ({
    value: h,
    type: String,
    fontWeight: 'bold',
    textColor: '#FFFFFF',
    backgroundColor: '#1F4E79',
  }));
  return {
    sheet: name,
    data: [header, ...rows.map((r) => r.map((v, i) => toCell(v, i === statusCol)))],
    columns: widths.map((width) => ({ width })),
    stickyRowsCount: 1,
    ...(rows.length
      ? { autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } } }
      : {}),
  };
}

export async function writeInventoryExcel(
  rows: InventoryRow[],
  coverage: ScenarioCoverage[],
  meta: InventoryMeta,
  file: string,
): Promise<void> {
  const sheets = [
    sheet(
      'Test Inventory',
      INVENTORY_COLUMNS,
      rows.map(inventoryCells),
      [26, 16, 16, 18, 52, 30, 56, 26, 40, 10, 50, 12, 20, 26, 40, 10, 60, 70],
      11,
    ),
    sheet('Summary', SUMMARY_COLUMNS, summaryRows(rows), [20, 8, 8, 8, 8, 8, 8, 10]),
    sheet('Summary by App', SUMMARY_COLUMNS, summaryRows(rows, 'app'), [20, 8, 8, 8, 8, 8, 8, 10]),
    sheet(
      'Scenario Coverage',
      ['Scenario Id', 'Scenario', 'Type', 'Tests', 'Coverage Status', 'Test Case Ids'],
      coverage.map((c) => [c.id, c.scenario, c.type, c.tests, c.status, c.testCaseIds.join(', ')]),
      [11, 70, 16, 8, 16, 60],
      4,
    ),
    sheet(
      'Info',
      ['Item', 'Value'],
      [
        ['Generated', meta.generatedAt],
        ['Environment', meta.environment],
        ['Applications', meta.apps.join('\n')],
        ['Results from run', meta.run],
        ['Git', meta.git],
        ['Tests', rows.length],
        ['Test executions (tests × projects)', rows.reduce((n, r) => n + r.projects.length, 0)],
        [
          'Test Case Id rule',
          'TC-[<APP>-]<TYPE>-<NNN>, numbered by file, line and title within each app and type; ids shift when tests are added or moved',
        ],
      ],
      [34, 100],
    ),
  ];
  await writeXlsxFile(sheets).toFile(file);
}

const esc = (s: string | number | null | undefined) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );

function htmlTable(
  id: string,
  headers: readonly string[],
  rows: Array<Array<string | number>>,
  statusCol?: number,
): string {
  const head = headers.map((h) => `<th>${esc(h)}</th>`).join('');
  const body = rows
    .map(
      (r) =>
        `<tr>${r.map((v, i) => `<td${i === statusCol && FILL[String(v)] ? ` style="background:${FILL[String(v)]}"` : ''}>${esc(v)}</td>`).join('')}</tr>`,
    )
    .join('\n');
  return `<table id="${id}"><thead><tr>${head}</tr></thead><tbody>\n${body}\n</tbody></table>`;
}

/** One self-contained HTML file: summary cards, filterable inventory, scenario coverage and info. */
export function inventoryHtml(
  rows: InventoryRow[],
  coverage: ScenarioCoverage[],
  meta: InventoryMeta,
): string {
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const cards = [
    ['Tests', rows.length],
    ['Executions', rows.reduce((n, r) => n + r.projects.length, 0)],
    ['Passed', count('Passed')],
    ['Failed', count('Failed')],
    ['Flaky', count('Flaky')],
    ['Not run', count('Not run') + count('Skipped')],
    [
      'Scenarios covered',
      coverage.filter((c) => c.id !== '(none)' && c.tests > 0).length +
        ' / ' +
        coverage.filter((c) => c.id !== '(none)').length,
    ],
  ]
    .map(([k, v]) => `<div class="card"><div class="v">${esc(v)}</div><div class="k">${esc(k)}</div></div>`)
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Test inventory – ${esc(meta.generatedAt)}</title>
<style>
body{font-family:Segoe UI,Arial,sans-serif;margin:24px;color:#222}h1{color:#1F4E79;margin-bottom:4px}h2{color:#1F4E79;margin-top:32px}
.meta{color:#666;font-size:13px}.cards{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.card{border:1px solid #ddd;border-radius:6px;padding:10px 16px;min-width:110px}
.card .v{font-size:22px;font-weight:600;color:#1F4E79}.card .k{font-size:12px;color:#666}
table{border-collapse:collapse;width:100%;font-size:12px}th{background:#1F4E79;color:#fff;position:sticky;top:0;text-align:left}th,td{border:1px solid #ddd;padding:4px 6px;vertical-align:top}
tr:nth-child(even) td{background-color:#fafafa}input{padding:6px;width:360px;margin:8px 0}
</style></head><body>
<h1>Test inventory</h1>
<div class="meta">Generated ${esc(meta.generatedAt)} · environment ${esc(meta.environment)} (${esc(meta.apps.length)} apps) · results from run ${esc(meta.run)} · ${esc(meta.git)}</div>
<div class="cards">${cards}</div>
<h2>Summary by type</h2>${htmlTable('summary', SUMMARY_COLUMNS, summaryRows(rows))}
<h2>Summary by application</h2>${htmlTable('summary-app', SUMMARY_COLUMNS, summaryRows(rows, 'app'))}
<h2>All tests</h2><input id="filter" placeholder="Filter: id, app, file, title, tag, project, status…" aria-label="Filter tests">
${htmlTable('inventory', INVENTORY_COLUMNS, rows.map(inventoryCells), 11)}
<h2>Scenario coverage</h2>${htmlTable(
    'coverage',
    ['Scenario Id', 'Scenario', 'Type', 'Tests', 'Coverage Status', 'Test Case Ids'],
    coverage.map((c) => [c.id, c.scenario, c.type, c.tests, c.status, c.testCaseIds.join(', ')]),
    4,
  )}
<script>
document.getElementById('filter').addEventListener('input', function (e) {
  var q = e.target.value.toLowerCase();
  document.querySelectorAll('#inventory tbody tr').forEach(function (tr) { tr.style.display = tr.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
});
</script></body></html>`;
}
