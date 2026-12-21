/**
 * Opens a run's reports.
 *
 *   npm run report:html   [-- <run>]   Playwright HTML report (traces, screenshots, videos)
 *   npm run report:allure [-- <run>]   Allure report (history, categories, timeline)
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { resolveRunDir } from '@reporting/run-context';

const [kind, target] = process.argv.slice(2);
const dir = resolveRunDir(target);
const node = (script: string, args: string[]) =>
  spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' }).status ?? 1;

if (kind === 'html') {
  process.exit(
    node(path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js'), [
      'show-report',
      path.join(dir, 'html'),
    ]),
  );
} else if (kind === 'allure') {
  const allure = path.join(
    path.dirname(require.resolve('allure-commandline/package.json')),
    'bin',
    process.platform === 'win32' ? 'allure.bat' : 'allure',
  );
  const out = path.join(dir, 'allure-report');
  // allure is a Java launcher script; on Windows a .bat must run through cmd.exe, with paths validated first.
  if (/[&|<>^%!"]/.test(dir)) throw new Error(`Unsafe characters in path: ${dir}`);
  const run = (args: string[]) =>
    process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', `"${allure}" ${args.map((a) => `"${a}"`).join(' ')}`], {
          stdio: 'inherit',
          windowsVerbatimArguments: true,
        }).status
      : spawnSync(allure, args, { stdio: 'inherit' }).status;
  if (run(['generate', path.join(dir, 'allure-results'), '--clean', '-o', out]) !== 0) process.exit(1);
  process.exit(run(['open', out]) ?? 1);
} else {
  console.error('Usage: tsx scripts/open-report.ts html|allure [run]');
  process.exit(2);
}
