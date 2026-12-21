/**
 * Creates the branded Word report for a run, from its summary.json and config/report-branding.cfg.
 *
 *   npm run report:word                         (latest run)
 *   npm run report:word -- <run id | run folder | part of a run id>
 *   npm run report:word -- --client "Contoso" --classification "Confidential"
 */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from '@utils/env';
import { PROJECT_ROOT } from '@settings/environment';
import { resolveRunDir } from '@reporting/run-context';
import type { RunSummary } from '@reporting/types';
import { loadBranding, writeWordReport } from '@reporting/word-report';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const value = args[i + 1];
    args.splice(i, 2);
    return value;
  };
  const overrides = {
    CLIENT: option('--client'),
    PROJECT: option('--project'),
    CLASSIFICATION: option('--classification'),
    AUTHOR: option('--author'),
  };
  const brandingFile = option('--branding') ?? PATHS.branding;
  const dir = resolveRunDir(args[0]);
  const summaryFile = path.join(dir, 'summary.json');
  if (!fs.existsSync(summaryFile)) throw new Error(`${summaryFile} not found. Was the run interrupted?`);
  const summary = JSON.parse(fs.readFileSync(summaryFile, 'utf8')) as RunSummary;
  const branding = loadBranding(brandingFile);
  for (const [key, value] of Object.entries(overrides))
    if (value) branding[key as keyof typeof overrides] = value;
  const out = path.join(dir, `${summary.runId}-E2E-Report.docx`);
  await writeWordReport(summary, branding, out, PROJECT_ROOT);
  console.log(`Word report: ${path.relative(process.cwd(), out)}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
