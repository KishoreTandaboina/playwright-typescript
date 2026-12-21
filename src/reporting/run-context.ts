import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from '@utils/env';

export const REPORTS_DIR = PATHS.results;
export const RUNS_DIR = path.join(REPORTS_DIR, 'runs');
export const LATEST_FILE = path.join(REPORTS_DIR, 'latest-run.json');

export function timestamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

export function sanitizeName(value: string, max = 80): string {
  return (
    value
      .replace(/[^A-Za-z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, max) || 'run'
  );
}

/**
 * One id per run, shared by the main process and all workers through E2E_RUN_ID:
 * <YYYYMMDD-HHMMSS>-<env>[-<suite>], with -2, -3 ... added if the folder already exists.
 */
export function ensureRunId(envName: string): string {
  if (process.env.E2E_RUN_ID) return process.env.E2E_RUN_ID;
  const suite = process.env.E2E_SUITE ? `-${sanitizeName(process.env.E2E_SUITE, 30)}` : '';
  const base = `${timestamp()}-${sanitizeName(envName, 32)}${suite}`;
  let id = base;
  for (let n = 2; fs.existsSync(path.join(RUNS_DIR, id)); n++) id = `${base}-${n}`;
  process.env.E2E_RUN_ID = id;
  return id;
}

export function runDir(runId: string): string {
  return path.join(RUNS_DIR, runId);
}

/** Resolves a run folder from a path, a run id, or (default) the latest run. */
export function resolveRunDir(target?: string): string {
  if (target) {
    if (fs.existsSync(target) && fs.statSync(target).isDirectory()) return path.resolve(target);
    const byId = runDir(sanitizeName(target, 120));
    if (fs.existsSync(byId)) return byId;
    if (fs.existsSync(RUNS_DIR)) {
      const match = fs
        .readdirSync(RUNS_DIR)
        .filter((d) => d.includes(target))
        .sort()
        .pop();
      if (match) return runDir(match);
    }
    throw new Error(`No run folder found for '${target}' under ${RUNS_DIR}.`);
  }
  if (fs.existsSync(LATEST_FILE)) {
    const latest = JSON.parse(fs.readFileSync(LATEST_FILE, 'utf8')) as { runDir?: string };
    if (latest.runDir && fs.existsSync(latest.runDir)) return latest.runDir;
  }
  // latest-run.json is missing or points at a deleted run: use the newest run folder that has a summary.
  const newest = fs.existsSync(RUNS_DIR)
    ? fs
        .readdirSync(RUNS_DIR)
        .filter((d) => fs.existsSync(path.join(RUNS_DIR, d, 'summary.json')))
        .sort()
        .pop()
    : undefined;
  if (newest) return runDir(newest);
  throw new Error(`No runs yet: no run folder with a summary.json under ${RUNS_DIR}. Run the tests first.`);
}
