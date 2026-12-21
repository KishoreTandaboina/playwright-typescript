import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestError,
  TestResult,
} from '@playwright/test/reporter';
import { appSettings, loadEnvConfig, selectedAppIds } from '@settings/environment';
import { getSecrets } from '@settings/secrets';
import { sweepSecrets } from '@utils/artifact-sweeper';
import { PATHS } from '@utils/env';
import { redact } from '@utils/redact';
import { evidenceText, failureEvidence } from './evidence';
import { writeExcelReport } from './excel-report';
import { markdownSummary } from './markdown-report';
import { evaluateGate, loadGateConfig, rulesFor } from './quality-gate';
import { LATEST_FILE, timestamp } from './run-context';
import { classify } from './test-inventory';
import type { Outcome, RunSummary, TestRecord } from './types';

export interface E2EReporterOptions {
  runDir: string;
  gateFile?: string;
  /** Fail the run when the quality gate fails. Default true. */
  enforceGate?: boolean;
}

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const clean = (text: string) => redact(text.replace(ANSI, ''));

function git(args: string[]): string | undefined {
  try {
    return (
      execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 })
        .toString()
        .trim() || undefined
    );
  } catch {
    return undefined;
  }
}

function playwrightVersion(): string {
  try {
    return (require('@playwright/test/package.json') as { version: string }).version;
  } catch {
    return 'unknown';
  }
}

/**
 * Writes the per-run summary (JSON, Markdown, Excel), the daily execution log with START/END blocks,
 * and enforces the quality gate. Works for normal runs and for `playwright merge-reports` of sharded runs.
 */
export default class E2EReporter implements Reporter {
  private readonly runDir: string;
  private readonly gateFile: string;
  private readonly enforceGate: boolean;
  private readonly logFile: string;
  private config!: FullConfig;
  private root!: Suite;
  private started = new Date();
  private readonly results = new Map<string, { test: TestCase; result: TestResult }>();
  private readonly globalErrors: string[] = [];
  /** `playwright test --list` only collects tests: write no run folder, log entry or gate result. */
  private readonly listOnly = process.argv.includes('--list');

  constructor(options: E2EReporterOptions) {
    this.runDir = path.resolve(options.runDir);
    this.gateFile = path.resolve(PATHS.root, options.gateFile ?? PATHS.qualityGate);
    this.enforceGate = options.enforceGate ?? true;
    this.logFile = path.join(PATHS.logs, `E2E_Logs_${timestamp().slice(0, 8)}.txt`);
  }

  printsToStdio(): boolean {
    return false;
  }

  private log(lines: string[]): void {
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
    fs.appendFileSync(this.logFile, redact(lines.join(os.EOL)) + os.EOL);
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.config = config;
    this.root = suite;
    if (this.listOnly) return;
    this.started = new Date();
    fs.mkdirSync(this.runDir, { recursive: true });
    const env = loadEnvConfig();
    try {
      // Registers secret values in this process so every report, log line and artifact sweep can mask them.
      getSecrets(env);
    } catch {
      // Secret location problems are reported by global setup.
    }
    const projects = [...new Set(suite.allTests().map((t) => t.parent.project()?.name ?? ''))].filter(
      Boolean,
    );
    this.log([
      '='.repeat(100),
      `START  ${this.started.toISOString()}  run=${path.basename(this.runDir)}`,
      `  Environment : ${env.name} (${env.description})`,
      ...selectedAppIds(env).map((id, i) => {
        const a = appSettings(env, id);
        return `  ${i ? '            ' : 'Apps        '}: ${id} ${a.enabled ? 'ENABLED ' : 'disabled'} ${a.baseUrl}${a.apiBaseUrl ? ` | ${a.apiBaseUrl}` : ''}`;
      }),
      `  Suite       : ${process.env.E2E_SUITE ?? '(custom)'}`,
      `  Projects    : ${projects.join(', ')}`,
      `  Tests       : ${suite.allTests().length}`,
      `  Workers     : ${config.workers}${config.shard ? `  Shard: ${config.shard.current}/${config.shard.total}` : ''}`,
      `  Grep        : ${String(config.grep)}  GrepInvert: ${String(config.grepInvert ?? '')}`,
      `  Destructive : ${env.allowDestructive ? 'allowed' : 'skipped (@destructive)'}`,
      `  Git         : ${git(['rev-parse', '--short', 'HEAD']) ?? process.env.GITHUB_SHA ?? process.env.BUILD_SOURCEVERSION ?? 'n/a'}`,
      `  Host        : ${os.hostname()} ${os.platform()} node ${process.version} playwright ${playwrightVersion()}`,
      `  Gate file   : ${this.gateFile}`,
      `  Output      : ${this.runDir}`,
    ]);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.results.set(test.id, { test, result });
  }

  onError(error: TestError): void {
    this.globalErrors.push(clean(error.message ?? error.value ?? 'unknown error'));
  }

  private record(test: TestCase, result: TestResult | undefined): TestRecord {
    const outcomeMap: Record<string, Outcome> = {
      expected: 'passed',
      unexpected: 'failed',
      flaky: 'flaky',
      skipped: 'skipped',
    };
    // A test with no result did not run because a dependency failed or the run stopped: count it as failed,
    // so critical tests that never ran cannot pass the quality gate.
    let outcome: Outcome = result ? (outcomeMap[test.outcome()] ?? 'failed') : 'failed';
    if (result?.status === 'skipped') outcome = 'skipped';
    const annotations = [...test.annotations, ...(result?.annotations ?? [])];
    const numeric = (type: string) => {
      const values = annotations.filter((a) => a.type === type).map((a) => Number(a.description));
      return values.length ? values.reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0) : undefined;
    };
    const lcp = annotations.filter((a) => a.type === 'perf-lcp-ms').map((a) => Number(a.description));
    const titlePath = test.titlePath().filter(Boolean);
    const file = path.relative(PATHS.root, test.location.file).replace(/\\/g, '/');
    const error = result?.errors.map((e) => clean(e.message ?? e.value ?? '')).join('\n---\n');
    return {
      id: test.id,
      project: test.parent.project()?.name ?? '',
      app: classify(file).app,
      file,
      line: test.location.line,
      suite: titlePath.slice(2, -1).join(' > '),
      title: test.title,
      tags: test.tags,
      outcome,
      startedAt: result?.startTime.toISOString(),
      durationMs: result?.duration ?? 0,
      retries: result?.retry ?? 0,
      error: error || (result ? undefined : 'Did not run (interrupted or a dependency failed)'),
      a11yViolations: numeric('a11y-violations'),
      lcpMs: lcp.length ? Math.max(...lcp) : undefined,
      annotations: annotations.map((a) => ({
        type: a.type,
        description: a.description ? clean(a.description) : undefined,
      })),
      attachments: (result?.attachments ?? []).map((a) => a.name),
      evidence:
        outcome === 'failed' || outcome === 'flaky'
          ? failureEvidence(result?.attachments ?? [], PATHS.root)
          : undefined,
    };
  }

  async onEnd(result: FullResult): Promise<{ status?: FullResult['status'] } | undefined> {
    if (this.listOnly) return undefined;
    const finished = new Date();
    const env = loadEnvConfig();
    const tests = this.root.allTests().map((t) => this.record(t, this.results.get(t.id)?.result));
    const n = (o: Outcome) => tests.filter((t) => t.outcome === o).length;
    const executed = tests.length - n('skipped');
    const durationMs = Math.max(result.duration, finished.getTime() - this.started.getTime());

    let gate: RunSummary['gate'] = { file: this.gateFile, status: 'SKIPPED', results: [] };
    const reasons: string[] = [];
    if (fs.existsSync(this.gateFile)) {
      try {
        const results = evaluateGate(rulesFor(loadGateConfig(this.gateFile), env.name), tests, durationMs);
        gate = {
          file: this.gateFile,
          status: results.some((r) => r.status === 'FAIL') ? 'FAILED' : 'PASSED',
          results,
        };
      } catch (error) {
        gate = { file: this.gateFile, status: 'FAILED', results: [] };
        reasons.push(`quality gate error: ${(error as Error).message}`);
      }
    }
    if (result.status !== 'passed') reasons.push(`playwright status ${result.status}`);
    if (n('failed')) reasons.push(`${n('failed')} failed test(s)`);
    for (const r of gate.results.filter((g) => g.status === 'FAIL'))
      reasons.push(`gate '${r.name}' ${r.actual ?? 'no data'} (needs ${r.threshold})`);
    if (this.globalErrors.length) reasons.push(`${this.globalErrors.length} global error(s)`);
    const failed = result.status !== 'passed' || (this.enforceGate && gate.status === 'FAILED');

    const rel = (p: string) => path.relative(PATHS.root, p).replace(/\\/g, '/');
    const runId = path.basename(this.runDir);
    const artifacts: Record<string, string> = {
      summaryJson: rel(path.join(this.runDir, 'summary.json')),
      summaryMarkdown: rel(path.join(this.runDir, 'summary.md')),
      excel: rel(path.join(this.runDir, `${runId}-summary.xlsx`)),
      html: rel(path.join(this.runDir, 'html', 'index.html')),
      junit: rel(path.join(this.runDir, 'junit.xml')),
      json: rel(path.join(this.runDir, 'results.json')),
      allureResults: rel(path.join(this.runDir, 'allure-results')),
      executionLog: rel(this.logFile),
    };

    const summary: RunSummary = {
      runId,
      environment: env.name,
      apps: selectedAppIds(env).map((id) => {
        const { displayName, enabled, baseUrl, apiBaseUrl } = appSettings(env, id);
        return { id, displayName, enabled, baseUrl, apiBaseUrl };
      }),
      suite: process.env.E2E_SUITE,
      startedAt: this.started.toISOString(),
      finishedAt: finished.toISOString(),
      durationMs,
      playwrightStatus: result.status,
      outcome: failed ? 'FAILED' : 'PASSED',
      failureReasons: reasons,
      totals: {
        total: tests.length,
        passed: n('passed'),
        failed: n('failed'),
        flaky: n('flaky'),
        skipped: n('skipped'),
        passRate: executed ? Math.round(((n('passed') + n('flaky')) / executed) * 10000) / 100 : 0,
      },
      projects: [...new Set(tests.map((t) => t.project))],
      workers: this.config.workers,
      shard: this.config.shard ? `${this.config.shard.current}/${this.config.shard.total}` : undefined,
      git: {
        commit: git(['rev-parse', 'HEAD']) ?? process.env.GITHUB_SHA ?? process.env.BUILD_SOURCEVERSION,
        branch:
          git(['rev-parse', '--abbrev-ref', 'HEAD']) ??
          process.env.GITHUB_REF_NAME ??
          process.env.BUILD_SOURCEBRANCHNAME,
      },
      host: {
        os: `${os.platform()} ${os.release()}`,
        node: process.version,
        playwright: playwrightVersion(),
        ci: !!process.env.CI,
      },
      gate,
      globalErrors: this.globalErrors,
      tests,
      artifacts,
    };

    fs.mkdirSync(this.runDir, { recursive: true });
    fs.writeFileSync(path.join(this.runDir, 'summary.json'), JSON.stringify(summary, null, 2));
    const md = markdownSummary(summary);
    fs.writeFileSync(path.join(this.runDir, 'summary.md'), md);
    const reportWarnings: string[] = [];
    try {
      await writeExcelReport(summary, path.join(this.runDir, `${runId}-summary.xlsx`));
    } catch (error) {
      reportWarnings.push(`Excel report not written: ${(error as Error).message}`);
    }
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
    fs.writeFileSync(
      LATEST_FILE,
      JSON.stringify(
        { runId, runDir: this.runDir, outcome: summary.outcome, finishedAt: summary.finishedAt },
        null,
        2,
      ),
    );
    const swept = sweepSecrets(this.runDir);

    const t = summary.totals;
    this.log([
      `END    ${finished.toISOString()}  run=${runId}  duration=${(durationMs / 1000).toFixed(1)}s`,
      `  Totals      : ${t.total} tests, ${t.passed} passed, ${t.failed} failed, ${t.flaky} flaky, ${t.skipped} skipped, pass rate ${t.passRate}%`,
      ...(swept.length
        ? [
            `  Secret sweep: masked secret values in ${swept.length} artifact file(s); review how they were exposed`,
          ]
        : []),
      ...reportWarnings.map((w) => `  Warning     : ${w}`),
      ...gate.results.map(
        (g) =>
          `  Gate        : ${g.status.padEnd(4)} ${g.name} [${g.filter}] actual=${g.actual ?? 'no data'} threshold ${g.threshold}`,
      ),
      ...tests
        .filter((x) => x.outcome === 'failed')
        .flatMap((x) => [
          `  Failed      : [${x.project}] ${x.file}:${x.line} ${x.title}`,
          ...(evidenceText(x.evidence) ? [`    Evidence  : ${evidenceText(x.evidence)}`] : []),
        ]),
      ...tests
        .filter((x) => x.outcome === 'flaky')
        .map((x) => `  Flaky       : [${x.project}] ${x.file}:${x.line} ${x.title}`),
      ...Object.entries(artifacts).map(([k, v]) => `  Artifact    : ${k.padEnd(15)} ${v}`),
      `  Outcome     : ${failed ? `FAILED: ${reasons.join('; ')}` : 'PASSED'}`,
    ]);

    process.stdout.write(
      `\n[e2e] ${summary.outcome} run ${runId}: ${t.passed} passed, ${t.failed} failed, ${t.flaky} flaky, ${t.skipped} skipped. ` +
        `Quality gate ${gate.status}.\n[e2e] Reports: ${rel(this.runDir)}  (Word report: npm run report:word)\n` +
        reportWarnings.map((w) => `[e2e] WARNING: ${w}\n`).join(''),
    );
    if (failed && result.status === 'passed') return { status: 'failed' };
    return undefined;
  }
}
