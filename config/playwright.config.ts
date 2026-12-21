import path from 'node:path';
import fs from 'node:fs';
import { defineConfig, devices, type Project, type ReporterDescription } from '@playwright/test';
import type { BaseTestFixtures, BaseWorkerFixtures } from '../src/base/fixtures/base.fixture';
import { enabledAppIds, loadEnvConfig, selectedAppIds } from '@settings/environment';
import { ensureRunId, runDir } from '@reporting/run-context';
import { PATHS, runtimeEnv } from '@utils/env';

const vars = runtimeEnv();
const env = loadEnvConfig();
process.env.TEST_ENV = env.name;
const RUN_ID = ensureRunId(env.name);
const RUN_DIR = runDir(RUN_ID);
const CI = vars.CI;
/** Shards write blob reports only; the merge step (playwright.merge.config.ts) builds every report and applies the quality gate. */
const BLOB = process.env.E2E_BLOB === '1';

export function reporters(dir: string): ReporterDescription[] {
  return [
    [CI ? 'dot' : 'list'],
    ['html', { outputFolder: path.join(dir, 'html'), open: 'never' }],
    ['junit', { outputFile: path.join(dir, 'junit.xml'), embedAnnotationsAsProperties: true }],
    ['json', { outputFile: path.join(dir, 'results.json') }],
    [
      'allure-playwright',
      {
        resultsDir: path.join(dir, 'allure-results'),
        detail: true,
        suiteTitle: true,
        environmentInfo: {
          environment: env.name,
          apps:
            enabledAppIds(env)
              .map((id) => `${id} ${env.apps[id]?.baseUrl}`)
              .join(', ') || 'none enabled',
          node: process.version,
        },
      },
    ],
    [
      path.join(PATHS.root, 'src', 'reporting', 'e2e-reporter.ts'),
      { runDir: dir, gateFile: PATHS.qualityGate },
    ],
    ...(CI ? ([['github']] as ReporterDescription[]) : []),
  ];
}

type Options = Partial<BaseTestFixtures & BaseWorkerFixtures>;
const TESTS = path.join(PATHS.root, 'tests');

/** UI tests: single-page behaviour (ui/) and multi-page business flows (e2e/), per app. */
const UI_TESTS = ['ui/**/*.spec.ts', 'e2e/**/*.spec.ts'];
const BROWSERS = [
  { suffix: 'chromium', device: devices['Desktop Chrome'], testMatch: [...UI_TESTS, 'a11y/**/*.spec.ts'] },
  { suffix: 'firefox', device: devices['Desktop Firefox'], testMatch: UI_TESTS },
  { suffix: 'webkit', device: devices['Desktop Safari'], testMatch: UI_TESTS },
  { suffix: 'edge', device: { ...devices['Desktop Edge'], channel: 'msedge' }, testMatch: UI_TESTS },
  { suffix: 'mobile-chrome', device: devices['Pixel 7'], testMatch: UI_TESTS },
];

/** The persona a test acts as unless it says otherwise: the first persona in tests/data/<env>/<app>.json. */
function defaultPersona(app: string): string | null {
  const file = path.join(PATHS.testData, env.name, `${app}.json`);
  if (!fs.existsSync(file)) return null;
  const personas = (JSON.parse(fs.readFileSync(file, 'utf8')) as { personas?: Record<string, unknown> })
    .personas;
  return Object.keys(personas ?? {})[0] ?? null;
}

/**
 * Projects for one application, named <app>-<kind> so a run can pick an app (--project="health-wealth-*") or a kind
 * across apps (--project="*-chromium"):
 *   <app>-health  → <app>-setup (signs every persona in) → <app>-chromium / firefox / webkit / edge / mobile-chrome
 *   <app>-health  → <app>-api            <app>-setup → <app>-visual
 */
function appProjects(app: string): Array<Project<Options, Options>> {
  const settings = env.apps[app];
  const dir = path.join(TESTS, 'apps', app);
  if (!settings || !fs.existsSync(dir)) return [];
  const persona = defaultPersona(app);
  const shared = { app, baseURL: settings.baseUrl, testIdAttribute: settings.testIdAttribute };
  return [
    { name: `${app}-health`, testDir: path.join(TESTS, 'setup'), testMatch: 'health.setup.ts', use: { app } },
    {
      name: `${app}-setup`,
      testDir: path.join(dir, 'setup'),
      testMatch: '*.setup.ts',
      dependencies: [`${app}-health`],
      use: { ...devices['Desktop Chrome'], ...shared, persona: null },
    },
    ...BROWSERS.map((b) => ({
      name: `${app}-${b.suffix}`,
      testDir: dir,
      testMatch: b.testMatch,
      dependencies: [`${app}-setup`],
      use: { ...b.device, ...shared, persona },
    })),
    { name: `${app}-api`, testDir: path.join(dir, 'api'), dependencies: [`${app}-health`], use: { app } },
    {
      name: `${app}-visual`,
      testDir: path.join(dir, 'visual'),
      dependencies: [`${app}-setup`],
      use: { ...devices['Desktop Chrome'], ...shared, persona },
    },
  ];
}

const APPS = selectedAppIds(env).filter((app) => fs.existsSync(path.join(TESTS, 'apps', app)));

const retries = vars.E2E_RETRIES ?? (CI ? Math.max(env.retries, 2) : env.retries);

export default defineConfig<Options, Options>({
  testDir: TESTS,
  outputDir: path.join(RUN_DIR, 'test-results'),
  // Baselines differ per OS and browser, so both are part of the path (Windows locally, Linux in CI).
  snapshotPathTemplate: '{testDir}/__snapshots__/{testFilePath}/{platform}-{projectName}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: CI,
  retries,
  workers: vars.E2E_WORKERS ?? env.workers,
  timeout: env.timeouts.test,
  globalTimeout: CI ? 60 * 60 * 1000 : undefined,
  maxFailures: vars.E2E_MAX_FAILURES,
  expect: {
    timeout: env.timeouts.expect,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide' },
  },
  // Protected environments never run tests that create, change or delete data.
  grepInvert: env.allowDestructive ? undefined : /@destructive/,
  globalSetup: path.join(PATHS.root, 'src', 'base', 'settings', 'global-setup.ts'),
  // --list only collects tests: print them and write no reports, so listing never looks like a (failed) run.
  reporter: process.argv.includes('--list')
    ? [['list']]
    : BLOB
      ? [['blob', { outputDir: PATHS.blob }], ['dot']]
      : reporters(RUN_DIR),
  use: {
    actionTimeout: env.timeouts.action,
    navigationTimeout: env.timeouts.navigation,
    ignoreHTTPSErrors: env.ignoreHTTPSErrors,
    locale: env.locale,
    timezoneId: env.timezoneId,
    trace: 'retain-on-failure',
    screenshot: { mode: 'only-on-failure', fullPage: true },
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'unit', testDir: path.join(TESTS, 'unit') },
    ...APPS.flatMap(appProjects),
    // Journeys that span apps (e.g. a scoping decision visible in retirement); they start signed out and sign in per app.
    {
      name: 'cross-app',
      testDir: path.join(TESTS, 'cross-app'),
      dependencies: APPS.filter((a) => env.apps[a]?.enabled).map((a) => `${a}-setup`),
      use: { ...devices['Desktop Chrome'], persona: null },
    },
  ],
});
