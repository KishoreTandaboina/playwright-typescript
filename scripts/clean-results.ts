/**
 * Deletes old run folders under results/runs (reports, traces, screenshots, videos) to reclaim disk space.
 * Run folders can be evidence for a client: check your retention rules before deleting. Nothing is deleted
 * without --yes; the default is a dry run that lists what would go.
 *
 *   npm run clean:results                       dry run: runs older than 30 days, always keeping the newest 10
 *   npm run clean:results -- --days 14 --keep 5 --yes
 */
import fs from 'node:fs';
import path from 'node:path';
import { RUNS_DIR } from '@reporting/run-context';

function numberOption(args: string[], name: string, fallback: number): number {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const value = Number(args[i + 1]);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number of 0 or more.`);
  return value;
}

function sizeOf(dir: string): number {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((sum, e) => {
    const p = path.join(dir, e.name);
    return sum + (e.isDirectory() ? sizeOf(p) : fs.statSync(p).size);
  }, 0);
}

const args = process.argv.slice(2);
const days = numberOption(args, '--days', 30);
const keep = numberOption(args, '--keep', 10);
const apply = args.includes('--yes');

const runs = fs.existsSync(RUNS_DIR)
  ? fs
      .readdirSync(RUNS_DIR, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => ({
        name: e.name,
        dir: path.join(RUNS_DIR, e.name),
        modified: fs.statSync(path.join(RUNS_DIR, e.name)).mtimeMs,
      }))
      .sort((a, b) => b.modified - a.modified)
  : [];
const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
const old = runs.slice(keep).filter((r) => r.modified < cutoff);

let bytes = 0;
for (const run of old) {
  bytes += sizeOf(run.dir);
  if (apply) fs.rmSync(run.dir, { recursive: true, force: true });
  console.log(`${apply ? 'Deleted' : 'Would delete'}: ${run.name}`);
}
console.log(
  `${old.length} of ${runs.length} run folder(s) older than ${days} days (newest ${keep} always kept), ${(bytes / 1024 / 1024).toFixed(1)} MB` +
    (apply || !old.length ? '.' : '. Add --yes to delete them.'),
);
