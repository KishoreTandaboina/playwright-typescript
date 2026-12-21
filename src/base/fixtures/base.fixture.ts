import fs from 'node:fs';
import { test as base, expect, type Page, type TestInfo } from '@playwright/test';
import { ApiClient } from '@api/api-client';
import { SIGNED_OUT, storageStatePath } from '@settings/constants';
import { appSettings, loadEnvConfig, type AppSettings, type EnvConfig } from '@settings/environment';
import { getSecrets, type Secrets } from '@settings/secrets';
import { PersonaSchema, PERSONA_ID, type Account } from '@models/app.types';
import { ClientDataSchema, ClientDirectory } from '@models/client.types';
import { scanAccessibility, type A11yScanOptions, type A11yScanResult } from '@utils/a11y';
import { measureWebVitals, type WebVitals } from '@utils/web-vitals';
import { dataGenerator, seedTestData, type DataGenerator } from '@utils/data-generator';
import { getLogger, type Logger } from '@utils/logger';
import { redact } from '@utils/redact';
import { loadTestData } from '@utils/test-data-loader';
import { z } from 'zod';

export interface BaseWorkerFixtures {
  /** Validated settings of the environment selected with TEST_ENV. */
  env: EnvConfig;
  /** Secrets by name: secrets.get('NAME'). */
  secrets: Secrets;
  /** The application this project tests (set per project in config/playwright.config.ts); '' for shared tests. */
  app: string;
  /** Settings of `app` in the current environment: URLs, enabled flag, test-id attribute. */
  appSettings: AppSettings;
  /** Client data shared by all apps (tests/data/<env>/shared/clients.json). */
  clients: ClientDirectory;
}

export interface BaseTestFixtures {
  /**
   * The end user the test acts as, e.g. 'member' or 'admin'. The test starts signed in as this persona (session
   * saved by the app's setup project). Override per file or describe: test.use({ persona: 'admin' });
   * use null for signed-out tests.
   */
  persona: string | null;
  /** Sign-in details of a persona of the current app: account() for the current persona, account('admin') for another. */
  account: (persona?: string) => Account;
  /** Typed API client bound to the current app's apiBaseUrl. */
  api: ApiClient;
  /** Per-test logger; the test's log is attached to the report as test-log.txt (redacted). */
  log: Logger;
  /** Faker-based data generator, seeded per test (E2E_DATA_SEED reproduces a run). */
  data: DataGenerator;
  a11y: (name: string, options?: A11yScanOptions) => Promise<A11yScanResult>;
  webVitals: (name: string) => Promise<WebVitals>;
  /** Skips every test of an app that is disabled in the environment file, with the reason. */
  appGuard: void;
}

const PersonasFileSchema = z.object({ personas: z.record(z.string().regex(PERSONA_ID), PersonaSchema) });

function createTestLogger(testInfo: TestInfo): { log: Logger; lines: string[] } {
  const lines: string[] = [];
  const log = getLogger(
    'test',
    { test: testInfo.titlePath.slice(1).join(' > '), project: testInfo.project.name, retry: testInfo.retry },
    (line) => lines.push(line),
  );
  return { log, lines };
}

/** Collects browser console errors and failed/5xx requests, attaches them, and optionally fails the test. */
async function withDiagnostics(
  page: Page,
  testInfo: TestInfo,
  env: EnvConfig,
  use: (page: Page) => Promise<void>,
) {
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(redact(msg.text()));
  });
  page.on('pageerror', (error) => consoleErrors.push(redact(`Uncaught: ${error.message}`)));
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? 'failed';
    if (!failure.includes('ERR_ABORTED'))
      failedRequests.push(redact(`${request.method()} ${request.url()} - ${failure}`));
  });
  page.on('response', (response) => {
    if (response.status() >= 500) {
      failedRequests.push(
        redact(`${response.request().method()} ${response.url()} - HTTP ${response.status()}`),
      );
    }
  });

  await use(page);

  if (consoleErrors.length) {
    await testInfo.attach('browser-console-errors.txt', {
      body: consoleErrors.join('\n'),
      contentType: 'text/plain',
    });
  }
  if (failedRequests.length) {
    await testInfo.attach('failed-network-requests.txt', {
      body: failedRequests.join('\n'),
      contentType: 'text/plain',
    });
  }
  if (env.failOnConsoleErrors && consoleErrors.length && testInfo.status === testInfo.expectedStatus) {
    throw new Error(
      `Browser console reported ${consoleErrors.length} error(s); see browser-console-errors.txt. (failOnConsoleErrors is on for '${env.name}')`,
    );
  }
}

/** Core fixtures shared by every test: app and persona, configuration, secrets, logging, data, diagnostics, a11y. */
export const test = base.extend<BaseTestFixtures, BaseWorkerFixtures>({
  env: [async ({}, use) => use(loadEnvConfig()), { scope: 'worker' }],
  secrets: [async ({ env }, use) => use(getSecrets(env)), { scope: 'worker' }],
  app: ['', { option: true, scope: 'worker' }],
  appSettings: [
    async ({ env, app }, use) => {
      if (!app) throw new Error('This test is not bound to an app: run it through an <app>-* project.');
      await use(appSettings(env, app));
    },
    { scope: 'worker' },
  ],
  clients: [
    async ({}, use) => use(new ClientDirectory(loadTestData('shared/clients', ClientDataSchema))),
    { scope: 'worker' },
  ],

  appGuard: [
    async ({ app, env }, use, testInfo) => {
      const settings = app ? env.apps[app] : undefined;
      testInfo.skip(
        !!settings && !settings.enabled,
        `App '${app}' is disabled in config/environments/${env.name}.json: set its URLs and "enabled": true.`,
      );
      await use();
    },
    { auto: true },
  ],

  persona: [null, { option: true }],

  // Start each test with the saved session of its persona; signed out when persona is null.
  storageState: async ({ app, env, persona }, use) => {
    if (!app || !persona || !env.apps[app]?.enabled) return use(SIGNED_OUT);
    const file = storageStatePath(app, persona);
    if (!fs.existsSync(file)) {
      throw new Error(
        `No saved session for persona '${persona}' of app '${app}' (${file}). The ${app}-setup project signs ` +
          `every persona in; run the test through its project (npm run pw -- --project=${app}-chromium), or check that ` +
          `the persona exists in tests/data/${env.name}/${app}.json.`,
      );
    }
    await use(file);
  },

  account: async ({ app, env, persona, secrets }, use) => {
    const personas = app ? loadTestData(app, PersonasFileSchema).personas : {};
    await use((name = persona ?? undefined) => {
      if (!name)
        throw new Error("No persona given: pass one, e.g. account('member'), or set test.use({ persona }).");
      const p = personas[name];
      if (!p) {
        throw new Error(
          `Unknown persona '${name}' for app '${app}'. Personas in tests/data/${env.name}/${app}.json: ${Object.keys(personas).join(', ')}`,
        );
      }
      return {
        persona: name,
        username: p.username,
        displayName: p.displayName,
        clientId: p.clientId,
        memberNumber: p.memberNumber,
        password: () => secrets.get(p.passwordSecret),
      };
    });
  },

  api: async ({ playwright, env, appSettings, log }, use) => {
    if (!appSettings.apiBaseUrl) {
      throw new Error(`App has no apiBaseUrl in config/environments/${env.name}.json.`);
    }
    const context = await playwright.request.newContext({
      baseURL: appSettings.apiBaseUrl,
      extraHTTPHeaders: { Accept: 'application/json', ...env.extraHTTPHeaders },
      ignoreHTTPSErrors: env.ignoreHTTPSErrors,
      timeout: env.timeouts.navigation,
    });
    await use(new ApiClient(context, log.child({ scope: 'api' })));
    await context.dispose();
  },

  log: [
    async ({}, use, testInfo) => {
      const { log, lines } = createTestLogger(testInfo);
      const seed = seedTestData();
      log.info(`START ${testInfo.title} [${testInfo.project.name}] retry=${testInfo.retry} dataSeed=${seed}`);
      await use(log);
      log.info(`END   ${testInfo.title} status=${testInfo.status} duration=${testInfo.duration}ms`);
      await testInfo.attach('test-log.txt', { body: lines.join('\n'), contentType: 'text/plain' });
    },
    { auto: true },
  ],

  data: async ({}, use) => use(dataGenerator),

  page: async ({ page, env }, use, testInfo) => withDiagnostics(page, testInfo, env, use),

  a11y: async ({ page, env }, use, testInfo) =>
    use((name, options) => scanAccessibility(page, testInfo, env, name, options)),
  webVitals: async ({ page }, use, testInfo) => use((name) => measureWebVitals(page, testInfo, name)),
});

export { expect };
