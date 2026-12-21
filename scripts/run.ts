/**
 * Launcher: shows what will run, asks for a typed RUN on protected environments, then runs Playwright.
 *
 *   npm run e2e -- [env] [suite] [--apps a,b] [--confirm RUN] [-- extra playwright args]
 *   npm run e2e -- qa regression
 *   npm run e2e -- qa smoke --apps health-wealth,retirement
 *   npm run e2e -- prod smoke --confirm RUN
 *
 * Projects are named <app>-<kind> (health-wealth-chromium, retirement-api, ...); a suite selects kinds with
 * wildcards (*-chromium) and --apps narrows the run to some applications (sets E2E_APPS).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline/promises';
import { appSettings, listEnvironments, loadEnvConfig, selectedAppIds } from '@settings/environment';
import { getSecrets } from '@settings/secrets';
import { PATHS } from '@utils/env';

// Health checks and sign-in setup run automatically as project dependencies.
const SUITES: Record<string, { projects: string[]; grep?: string; description: string }> = {
  smoke: {
    projects: ['*-chromium', '*-api'],
    grep: '@smoke',
    description: 'Fast critical-path checks (UI + API) of every app',
  },
  regression: {
    projects: ['*-chromium', '*-api', 'cross-app'],
    description: 'Full functional regression on Chromium + API, plus cross-app journeys',
  },
  'cross-browser': {
    projects: ['*-chromium', '*-firefox', '*-webkit', '*-mobile-chrome'],
    description: 'UI suite on every browser and mobile',
  },
  api: { projects: ['*-api'], description: 'API tests only' },
  a11y: { projects: ['*-chromium'], grep: '@a11y', description: 'Accessibility (WCAG 2.1 AA) scans' },
  visual: { projects: ['*-visual'], description: 'Visual regression snapshots' },
  'cross-app': { projects: ['cross-app'], description: 'Journeys that span several applications' },
  full: {
    projects: ['*-chromium', '*-firefox', '*-webkit', '*-mobile-chrome', '*-api', 'cross-app'],
    description: 'Everything except visual',
  },
};

function usage(): never {
  console.log(`Usage: npm run e2e -- [env] [suite] [--apps a,b] [--confirm RUN] [-- playwright args]
  env   : ${listEnvironments().join(', ')} (default: TEST_ENV or dev)
  --apps: run only these applications (default: all apps of the environment)
  suite : ${Object.entries(SUITES)
    .map(([k, v]) => `\n          ${k.padEnd(14)} ${v.description}`)
    .join('')}`);
  process.exit(2);
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const sep = argv.indexOf('--');
  const own = sep >= 0 ? argv.slice(0, sep) : argv;
  const extra = sep >= 0 ? argv.slice(sep + 1) : [];
  let confirm: string | undefined;
  const positional: string[] = [];
  for (let i = 0; i < own.length; i++) {
    const arg = own[i] as string;
    if (arg === '--confirm') confirm = own[++i];
    else if (arg === '--apps') process.env.E2E_APPS = own[++i] ?? '';
    else if (arg === '-h' || arg === '--help') usage();
    else if (arg.startsWith('-')) extra.push(arg);
    else positional.push(arg);
  }
  const envName = positional[0] ?? process.env.TEST_ENV ?? 'dev';
  const suiteName = positional[1] ?? 'smoke';
  const suite = SUITES[suiteName];
  if (!suite || !listEnvironments().includes(envName)) usage();

  process.env.TEST_ENV = envName;
  process.env.E2E_SUITE = suiteName;
  const env = loadEnvConfig(envName);
  const secrets = getSecrets(env);
  const missing = secrets.missing();

  console.log(`
  Environment : ${env.name} - ${env.description}
  Apps        : ${selectedAppIds(env)
    .map((id) => {
      const a = appSettings(env, id);
      return `\n    ${id.padEnd(16)} ${a.enabled ? 'enabled ' : 'DISABLED'} ${a.baseUrl}`;
    })
    .join('')}
  Suite       : ${suiteName} - ${suite.description}
  Projects    : ${suite.projects.join(', ')}${suite.grep ? `  (grep ${suite.grep})` : ''}
  Destructive : ${env.allowDestructive ? 'allowed' : 'skipped (@destructive)'}
  Secrets     : ${secrets.source.file}${secrets.source.fileExists ? '' : ' (not found)'}${missing.length ? `\n  MISSING     : ${missing.join(', ')}` : ''}
  Extra args  : ${extra.join(' ') || '-'}
`);
  for (const warning of secrets.source.warnings) console.warn(`  WARNING: ${warning}`);

  if (env.requireConfirmation) {
    if (confirm !== 'RUN') {
      if (!process.stdin.isTTY) {
        console.error(`'${env.name}' needs confirmation: pass --confirm RUN for unattended runs.`);
        return 2;
      }
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const answer = (
        await rl.question(`Type RUN to start against '${env.name}' (anything else cancels): `)
      ).trim();
      rl.close();
      if (answer !== 'RUN') {
        console.log('Cancelled.');
        return 1;
      }
    }
    process.env.E2E_CONFIRM = 'RUN';
  }

  // Run Playwright's CLI with this Node binary directly: no shell, so no argument injection or quoting issues.
  const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
  const args = [
    cli,
    'test',
    '--config',
    path.join(PATHS.config, 'playwright.config.ts'),
    ...suite.projects.map((p) => `--project=${p}`),
    ...(suite.grep ? ['--grep', suite.grep] : []),
    ...extra,
  ];
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env: process.env });
  return result.status ?? 1;
}

main().then(
  (code) => process.exit(code),
  (error: Error) => {
    console.error(error.message);
    process.exit(1);
  },
);
