import type { RunSummary, TestRecord } from './types';

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const name = (t: TestRecord) => (t.suite ? `${t.suite} > ${t.title}` : t.title);

/** A short Markdown summary for the console log, pull requests and the CI job summary. */
export function markdownSummary(s: RunSummary): string {
  const t = s.totals;
  const icon = s.outcome === 'PASSED' ? '✅' : '❌';
  const lines = [
    `## ${icon} E2E run ${s.runId}: ${s.outcome}`,
    '',
    `| Environment | Tests | Passed | Failed | Flaky | Skipped | Pass rate | Duration | Gate |`,
    `|---|---|---|---|---|---|---|---|---|`,
    `| ${s.environment} | ${t.total} | ${t.passed} | ${t.failed} | ${t.flaky} | ${t.skipped} | ${t.passRate}% | ${(s.durationMs / 60000).toFixed(1)} min | ${s.gate.status} |`,
    '',
  ];
  if (s.gate.results.length) {
    lines.push(
      '### Quality gate',
      '',
      '| Rule | Scope | Threshold | Actual | Status |',
      '|---|---|---|---|---|',
    );
    for (const r of s.gate.results) {
      lines.push(
        `| ${esc(r.name)} | ${esc(r.filter)} | ${r.threshold} | ${r.actual ?? 'no data'} | ${r.status} |`,
      );
    }
    lines.push('');
  }
  const failed = s.tests.filter((r) => r.outcome === 'failed');
  if (failed.length) {
    lines.push('### Failed tests', '', '| Project | Test | Error |', '|---|---|---|');
    for (const r of failed.slice(0, 50)) {
      lines.push(
        `| ${r.project} | ${esc(name(r))} | ${esc((r.error ?? '').split('\n')[0] ?? '').slice(0, 200)} |`,
      );
    }
    lines.push('');
  }
  const flaky = s.tests.filter((r) => r.outcome === 'flaky');
  if (flaky.length) {
    lines.push('### Flaky tests (passed on retry)', '');
    for (const r of flaky) lines.push(`- ${r.project}: ${esc(name(r))} (${r.retries} retries)`);
    lines.push('');
  }
  if (s.failureReasons.length) lines.push(`**Failure reasons:** ${s.failureReasons.join('; ')}`, '');
  return lines.join('\n');
}
