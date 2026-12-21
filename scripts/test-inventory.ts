/**
 * Test inventory: lists every test in the repository WITHOUT running it, with a Test Case Id, type, file, suite,
 * tags, browsers/projects, test-plan scenario and (by default) its result in the latest run. Writes Excel and/or HTML
 * to results/inventory/.
 *
 *   npm run report:inventory                         Excel + HTML; each test's result and Last Run from its newest run
 *   npm run report:inventory -- --format html        excel | html | both
 *   npm run report:inventory -- --run <run id>       results from a specific run
 *   npm run report:inventory -- --no-results         inventory only
 *   npm run report:inventory -- --project chromium   only tests of these projects (repeatable)
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { writeInventoryExcel, inventoryHtml, type InventoryMeta } from '@reporting/inventory-report';
import { resolveRunDir, RUNS_DIR, timestamp } from '@reporting/run-context';
import {
  buildInventory,
  flattenListing,
  loadPlanScenarios,
  scenarioCoverage,
  type ListedSuite,
} from '@reporting/test-inventory';
import type { RunSummary } from '@reporting/types';
import { loadEnvConfig } from '@settings/environment';
import { PATHS } from '@utils/env';

function option(args: string[], name: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i++)
    if (args[i] === name && args[i + 1]) values.push(args[i + 1] as string);
  return values;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const format = option(args, '--format')[0] ?? 'both';
  if (!['excel', 'html', 'both'].includes(format))
    throw new Error(`--format must be excel, html or both (got '${format}').`);
  const projects = option(args, '--project');

  // Collect the tests exactly as Playwright sees them (all projects unless filtered); nothing is executed.
  const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
  const listed = spawnSync(
    process.execPath,
    [
      cli,
      'test',
      '--config',
      path.join(PATHS.config, 'playwright.config.ts'),
      '--list',
      '--reporter=json',
      ...projects.map((p) => `--project=${p}`),
    ],
    {
      cwd: PATHS.root,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, LOG_CONSOLE_LEVEL: 'off' },
    },
  );
  const start = listed.stdout.indexOf('{');
  if (listed.status !== 0 || start < 0)
    throw new Error(`Listing tests failed:\n${listed.stderr || listed.stdout}`);
  const json = JSON.parse(listed.stdout.slice(start)) as {
    suites: ListedSuite[];
    errors?: Array<{ message?: string }>;
  };
  if (json.errors?.length)
    throw new Error(`Test files have errors:\n${json.errors.map((e) => e.message).join('\n')}`);

  // Results: by default every saved run, so each test shows its own last run; --run limits it to one run.
  const runs: RunSummary[] = [];
  let runLabel = 'none (inventory only)';
  if (!args.includes('--no-results')) {
    const readSummary = (dir: string) =>
      JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8')) as RunSummary;
    const chosen = option(args, '--run')[0];
    try {
      if (chosen) {
        const summary = readSummary(resolveRunDir(chosen));
        runs.push(summary);
        runLabel = `run ${summary.runId} (${summary.outcome}, ${summary.finishedAt})`;
      } else {
        const dirs = fs.existsSync(RUNS_DIR)
          ? fs.readdirSync(RUNS_DIR).filter((d) => fs.existsSync(path.join(RUNS_DIR, d, 'summary.json')))
          : [];
        for (const d of dirs) {
          try {
            runs.push(readSummary(path.join(RUNS_DIR, d)));
          } catch {
            console.warn(`Skipped unreadable run summary: ${d}`);
          }
        }
        const newest = [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
        runLabel = newest
          ? `latest result of each test across ${runs.length} run(s); newest ${newest.runId} (${newest.outcome})`
          : 'none – no runs with a summary.json yet';
      }
    } catch (error) {
      runLabel = `none – ${(error as Error).message}`;
    }
  }

  const scenarios = loadPlanScenarios(path.join(PATHS.root, 'tests', 'plans'));
  const rows = buildInventory(flattenListing(json.suites), scenarios, runs);
  const coverage = scenarioCoverage(rows, scenarios);
  const env = loadEnvConfig();
  let git = 'n/a';
  try {
    git = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
    git += ` @ ${execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()}`;
  } catch {
    // Not a git repository.
  }
  const meta: InventoryMeta = {
    generatedAt: new Date().toISOString(),
    environment: env.name,
    apps: Object.entries(env.apps).map(
      ([id, a]) =>
        `${id} (${a.enabled ? 'enabled' : 'disabled'}) ${a.baseUrl}${a.apiBaseUrl ? ` | ${a.apiBaseUrl}` : ''}`,
    ),
    run: runLabel,
    git,
  };

  const outDir = path.join(PATHS.results, 'inventory');
  fs.mkdirSync(outDir, { recursive: true });
  const base = path.join(outDir, `${timestamp()}-test-inventory`);
  const written: string[] = [];
  if (format !== 'html') {
    await writeInventoryExcel(rows, coverage, meta, `${base}.xlsx`);
    written.push(`${base}.xlsx`);
  }
  if (format !== 'excel') {
    fs.writeFileSync(`${base}.html`, inventoryHtml(rows, coverage, meta));
    written.push(`${base}.html`);
  }

  const count = (key: (r: (typeof rows)[number]) => string) =>
    [...new Set(rows.map(key))].map((k) => `${k} ${rows.filter((r) => key(r) === k).length}`).join(', ');
  const byType = count((r) => r.type);
  const byApp = count((r) => r.app || '(framework)');
  const uncovered = coverage.filter((c) => c.id !== '(none)' && c.status === 'Not covered').map((c) => c.id);
  console.log(
    `Tests: ${rows.length} (${byType}); by app: ${byApp}; executions across projects: ${rows.reduce((n, r) => n + r.projects.length, 0)}`,
  );
  console.log(`Results from: ${runLabel}`);
  console.log(
    `Plan scenarios: ${coverage.filter((c) => c.id !== '(none)').length}${uncovered.length ? `, not covered: ${uncovered.join(', ')}` : ', all covered'}`,
  );
  for (const f of written) console.log(`Report: ${path.relative(PATHS.root, f)}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
