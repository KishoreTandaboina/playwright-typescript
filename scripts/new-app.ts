/**
 * Scaffolds a new application of the client: page objects, fixture, API client, data schema, tests for every test
 * type, test data for every environment, a test plan, and the app's entry in every config/environments/*.json.
 * Existing files are never overwritten, so it is safe to re-run (e.g. after adding an environment).
 *
 *   npm run new:app -- <app-id> [--name "Display Name"] [--code XY] [--personas member,admin]
 *   npm run new:app -- health-wealth --name "Health and Wealth" --code HW
 */
import fs from 'node:fs';
import path from 'node:path';
import { APP_ID, envPrefix, listEnvironments } from '@settings/environment';
import { PERSONA_ID } from '@models/app.types';
import { PATHS } from '@utils/env';

interface Options {
  id: string;
  name: string;
  code: string;
  personas: string[];
}

function parseArgs(argv: string[]): Options {
  const id = argv.find((a) => !a.startsWith('--')) ?? '';
  const flag = (name: string) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (!APP_ID.test(id)) {
    throw new Error(
      'Usage: npm run new:app -- <app-id> [--name "Display Name"] [--code XY] [--personas member,admin]\n' +
        `<app-id> is lowercase letters, digits and dashes, e.g. health-wealth (got '${id}').`,
    );
  }
  const words = id.split('-');
  const name = flag('name') ?? words.map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');
  const code = (
    flag('code') ?? (words.length > 1 ? words.map((w) => w[0]).join('') : id.slice(0, 3))
  ).toUpperCase();
  if (!/^[A-Z]{2,6}$/.test(code)) throw new Error(`--code must be 2-6 letters (got '${code}').`);
  const personas = (flag('personas') ?? 'member,admin').split(',').map((p) => p.trim());
  const bad = personas.filter((p) => !PERSONA_ID.test(p));
  if (bad.length)
    throw new Error(`Invalid persona id(s): ${bad.join(', ')} (lowercase letters, digits, dashes).`);
  return { id, name, code, personas };
}

const pascal = (id: string) =>
  id
    .split('-')
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join('');
const camel = (id: string) => pascal(id).replace(/^./, (c) => c.toLowerCase());

const created: string[] = [];
const kept: string[] = [];

function write(rel: string, content: string) {
  const file = path.join(PATHS.root, rel);
  if (fs.existsSync(file)) {
    kept.push(rel);
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content.replace(/^\n/, ''), 'utf8');
  created.push(rel);
}

function sourceFiles({ id, name }: Options) {
  const P = pascal(id);
  const c = camel(id);
  const src = `src/apps/${id}`;

  write(
    `${src}/${id}.types.ts`,
    `
import { AppDataSchema } from '@models/app.types';

/**
 * ${name} test data (tests/data/<env>/${id}.json): the app's personas plus any static data its tests need.
 * Add fields with .extend({ ... }); data shared with the other apps belongs in tests/data/<env>/shared/clients.json.
 */
export const ${P}DataSchema = AppDataSchema;
`,
  );

  write(
    `${src}/pages/sign-in.page.ts`,
    `
import { SignInPage } from '@pages/sign-in.page';

/**
 * ${name} sign-in page. The base class finds the fields by label (username or email, password) and the
 * "Sign in" / "Log in" button; override path or any locator here when this app differs.
 */
export class ${P}SignInPage extends SignInPage {
  protected override readonly path: string = '/';
}
`,
  );

  write(
    `${src}/pages/home.page.ts`,
    `
import { AppHeader } from '@components/app-header.component';
import { BasePage } from '@pages/base.page';

/** ${name} home page (the landing page after sign-in). Locators and actions only: assertions live in the specs. */
export class ${P}HomePage extends BasePage {
  protected readonly path = '/';
  /** Header shared by the client's apps: signed-in user, client name, sign-out. */
  readonly header = new AppHeader(this.page, this.page.getByRole('banner'), this.log);
  readonly heading = this.page.getByRole('heading', { level: 1 });
  readonly mainNavigation = this.page.getByRole('navigation', { name: /main/i });
  protected readonly readyLocator = this.heading;
}
`,
  );

  write(
    `${src}/api/${id}.api.ts`,
    `
import { z } from 'zod';
import { ApiClient } from '@api/api-client';

const HealthSchema = z.looseObject({ status: z.string() });
export type ${P}Health = z.infer<typeof HealthSchema>;

/**
 * ${name} domain API client: one method per business operation, typed with zod schemas. Use it to check the API
 * and to seed and clean up data for UI tests (faster and less flaky than doing it through the UI).
 */
export class ${P}Api {
  constructor(private readonly api: ApiClient) {}

  /** The service's health endpoint; change the path to the app's real one. */
  async health(): Promise<${P}Health> {
    const { body } = await this.api.get('health', { expectStatus: 200 });
    return ApiClient.parse(HealthSchema, body, '${id} health');
  }
}
`,
  );

  write(
    `${src}/fixture.ts`,
    `
import { test as base, expect } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { ${P}Api } from './api/${id}.api';
import { ${P}DataSchema } from './${id}.types';
import { ${P}HomePage } from './pages/home.page';
import { ${P}SignInPage } from './pages/sign-in.page';

interface ${P}Fixtures {
  signInPage: ${P}SignInPage;
  homePage: ${P}HomePage;
  ${c}Api: ${P}Api;
  ${c}Data: ReturnType<typeof ${P}DataSchema.parse>;
}

/**
 * Test API of ${name}: \`import { test, expect } from '@apps/${id}/fixture'\` in tests/apps/${id}. Adds the
 * app's page objects, API client and test data to the shared fixtures (persona, account, clients, api, log, data).
 * Register every new page object here; specs never construct page objects themselves.
 */
export const test = base.extend<${P}Fixtures>({
  signInPage: async ({ page, log }, use) => use(new ${P}SignInPage(page, log)),
  homePage: async ({ page, log }, use) => use(new ${P}HomePage(page, log)),
  ${c}Api: async ({ api }, use) => use(new ${P}Api(api)),
  ${c}Data: async ({}, use) => use(loadTestData('${id}', ${P}DataSchema)),
});

export { expect };
`,
  );
}

function testFiles({ id, name, code, personas }: Options) {
  const P = pascal(id);
  const c = camel(id);
  const dir = `tests/apps/${id}`;
  const member = personas[0] ?? 'member';
  const admin = personas.find((p) => p !== member);

  write(
    `${dir}/setup/auth.setup.ts`,
    `
import { expect, test as setup } from '@apps/${id}/fixture';
import { storageStatePath } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { ${P}DataSchema } from '@apps/${id}/${id}.types';

/**
 * Signs every ${name} persona in once and saves the session to results/.auth/${id}--<persona>.json.
 * Tests then start signed in as their persona (test.use({ persona })) without repeating the login.
 */
const { personas } = loadTestData('${id}', ${P}DataSchema);

for (const persona of Object.keys(personas)) {
  setup(\`sign in as \${persona}\`, async ({ page, signInPage, homePage, account }) => {
    await signInPage.open();
    await signInPage.signIn(account(persona));
    await homePage.waitForReady();
    await expect(homePage.heading).toBeVisible();
    await page.context().storageState({ path: storageStatePath('${id}', persona) });
  });
}
`,
  );

  write(
    `${dir}/ui/sign-in.spec.ts`,
    `
import { expect, test } from '@apps/${id}/fixture';

test.describe('${name} sign-in', { tag: '@${id}' }, () => {
  test.use({ persona: null });

  test.beforeEach(async ({ signInPage }) => {
    await signInPage.open();
  });

  test(
    'sign-in page asks for username and password',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: '${code}-U1' } },
    async ({ signInPage }) => {
      await expect(signInPage.username).toBeVisible();
      await expect(signInPage.password).toBeVisible();
      await expect(signInPage.submit).toBeEnabled();
    },
  );

  test(
    'wrong password is rejected with an error and no session',
    { tag: ['@regression'], annotation: { type: 'scenario', description: '${code}-U2' } },
    async ({ signInPage, account, data }) => {
      await signInPage.signInWithWrongPassword(account('${member}').username, data.uniqueId('wrong'));
      await expect(signInPage.error).toBeVisible();
      await expect(signInPage.submit).toBeVisible();
    },
  );
});
`,
  );

  write(
    `${dir}/e2e/${member}-home.spec.ts`,
    `
import { expect, test } from '@apps/${id}/fixture';

test.describe('${name} ${member} home', { tag: '@${id}' }, () => {
  test.use({ persona: '${member}' });

  test(
    '${member} sees their own name and client after sign-in',
    { tag: ['@smoke', '@critical'], annotation: { type: 'scenario', description: '${code}-E1' } },
    async ({ homePage, account, clients }) => {
      const user = account();

      await test.step('open the home page with the saved session', async () => {
        await homePage.open();
      });

      await test.step('the header shows the user and their client from the shared client data', async () => {
        await expect(homePage.header.userName).toContainText(user.displayName);
        await expect(homePage.header.clientName).toHaveText(clients.client(user.clientId ?? '').name);
      });
    },
  );

  test(
    'home page loads within the performance budget',
    { tag: ['@perf', '@regression'], annotation: { type: 'scenario', description: '${code}-E2' } },
    async ({ homePage, webVitals, env }) => {
      await homePage.open();
      const vitals = await webVitals('${id} home');
      expect(vitals.lcpMs ?? 0).toBeLessThanOrEqual(env.performance.lcpBudgetMs);
    },
  );
});
${
  admin
    ? `
test.describe('${name} ${admin} home', { tag: '@${id}' }, () => {
  test.use({ persona: '${admin}' });

  test(
    '${admin} lands on the home page with their own session',
    { tag: ['@regression'], annotation: { type: 'scenario', description: '${code}-E3' } },
    async ({ homePage, account }) => {
      await homePage.open();
      await expect(homePage.header.userName).toContainText(account().displayName);
    },
  );
});
`
    : ''
}`,
  );

  write(
    `${dir}/e2e/seed.spec.ts`,
    `
import { expect, test } from '@apps/${id}/fixture';

/**
 * Starting point for the Playwright AI agents (planner, generator, healer): opens ${name} signed in as
 * '${member}'. Agents explore the app from here and write plans to tests/plans and tests to tests/apps/${id}.
 */
test.use({ persona: '${member}' });

test('seed: ${member} home page', { tag: '@${id}' }, async ({ homePage }) => {
  await homePage.open();
  await expect(homePage.heading).toBeVisible();
});
`,
  );

  write(
    `${dir}/api/health.spec.ts`,
    `
import { expect, test } from '@apps/${id}/fixture';

test.describe('${name} API', { tag: ['@${id}', '@api'] }, () => {
  test(
    'health endpoint reports the service is up',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: '${code}-A1' } },
    async ({ ${c}Api }) => {
      const health = await ${c}Api.health();
      expect(health.status).toMatch(/up|ok|healthy/i);
    },
  );
});
`,
  );

  write(
    `${dir}/a11y/home.a11y.spec.ts`,
    `
import { expect, test } from '@apps/${id}/fixture';

test.describe('${name} accessibility, signed out', { tag: ['@${id}', '@a11y'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: '${code}-X1' } },
    async ({ signInPage, a11y }) => {
      await signInPage.open();
      expect((await a11y('${id} sign-in')).blocking).toEqual([]);
    },
  );
});

test.describe('${name} accessibility', { tag: ['@${id}', '@a11y'] }, () => {
  test(
    'home page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: '${code}-X2' } },
    async ({ homePage, a11y }) => {
      await homePage.open();
      expect((await a11y('${id} home')).blocking).toEqual([]);
    },
  );
});
`,
  );

  write(
    `${dir}/visual/sign-in.visual.spec.ts`,
    `
import { expect, test } from '@apps/${id}/fixture';

test.describe('${name} visual', { tag: ['@${id}', '@visual'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page matches the baseline',
    { annotation: { type: 'scenario', description: '${code}-V1' } },
    async ({ signInPage, page }) => {
      await signInPage.open();
      // First run creates the baseline (npm run pw -- --project=${id}-visual --update-snapshots); review it before committing.
      await expect(page).toHaveScreenshot('sign-in.png', { fullPage: true });
    },
  );
});
`,
  );

  write(
    `tests/plans/${id}-test-plan.md`,
    `
# ${name} – test plan

Scenarios for ${name}. Each automated test links to its scenario with
\`annotation: { type: 'scenario', description: '<Id>' }\`; \`npm run report:inventory\` shows the coverage.
Scenario ids start with the app code **${code}** so they are unique across the client's applications.

| Id | Scenario | Type | Priority | Persona | Automated in |
| --- | --- | --- | --- | --- | --- |
| ${code}-U1 | Sign-in page asks for username and password | UI | High | signed out | tests/apps/${id}/ui/sign-in.spec.ts |
| ${code}-U2 | Wrong password is rejected with an error and no session | UI | High | signed out | tests/apps/${id}/ui/sign-in.spec.ts |
| ${code}-E1 | ${member} sees their own name and client after sign-in | E2E | Critical | ${member} | tests/apps/${id}/e2e/${member}-home.spec.ts |
| ${code}-E2 | Home page loads within the performance budget | Performance | Medium | ${member} | tests/apps/${id}/e2e/${member}-home.spec.ts |
${admin ? `| ${code}-E3 | ${admin} lands on the home page with their own session | E2E | High | ${admin} | tests/apps/${id}/e2e/${member}-home.spec.ts |\n` : ''}| ${code}-A1 | API health endpoint reports the service is up | API | High | none | tests/apps/${id}/api/health.spec.ts |
| ${code}-X1 | Sign-in page has no blocking accessibility violations | Accessibility | High | signed out | tests/apps/${id}/a11y/home.a11y.spec.ts |
| ${code}-X2 | Home page has no blocking accessibility violations | Accessibility | High | ${member} | tests/apps/${id}/a11y/home.a11y.spec.ts |
| ${code}-V1 | Sign-in page matches the visual baseline | Visual | Low | signed out | tests/apps/${id}/visual/sign-in.visual.spec.ts |

Add the app's business scenarios below (for example: view policy, change contribution, submit a survey), each with
the next free id (${code}-E4, ${code}-U3, ...).
`,
  );
}

function dataAndConfig({ id, name, personas }: Options) {
  const prefix = envPrefix(id);
  const envs = listEnvironments();
  for (const envName of envs) {
    write(
      `tests/data/${envName}/${id}.json`,
      `${JSON.stringify(
        {
          _help: `${name} test data for '${envName}'. Personas are this app's end users; passwords come from the named secrets, never from this file. clientId / memberNumber link a persona to the shared client data (shared/clients.json).`,
          personas: Object.fromEntries(
            personas.map((p, i) => [
              p,
              {
                username: `e2e.${p}.${id}@client.example.test`,
                displayName: `E2E ${p[0]?.toUpperCase()}${p.slice(1)}`,
                passwordSecret: `${prefix}_${p.toUpperCase().replace(/-/g, '_')}_PASSWORD`,
                clientId: 'acme-insurance',
                ...(i === 0 ? { memberNumber: 'TST-MBR-00000001' } : {}),
              },
            ]),
          ),
        },
        null,
        2,
      )}\n`,
    );
    write(
      `tests/data/${envName}/shared/clients.json`,
      `${JSON.stringify(
        {
          _help:
            'Client data shared by every application: clients, their schemes and the test members that appear in all apps. Test identities only, never real personal data.',
          clients: [
            {
              id: 'acme-insurance',
              name: 'Acme Insurance Group (Test)',
              schemes: [
                { id: 'acme-health', name: 'Acme Health Plan', type: 'health' },
                { id: 'acme-wealth', name: 'Acme Wealth Account', type: 'wealth' },
                { id: 'acme-db-pension', name: 'Acme Retirement Plan', type: 'retirement' },
                { id: 'acme-staff-survey', name: 'Acme Benefits Survey', type: 'survey' },
              ],
            },
          ],
          members: [
            {
              memberNumber: 'TST-MBR-00000001',
              clientId: 'acme-insurance',
              firstName: 'Test',
              lastName: 'Member',
              schemes: ['acme-health', 'acme-wealth', 'acme-db-pension', 'acme-staff-survey'],
            },
          ],
        },
        null,
        2,
      )}\n`,
    );

    const file = path.join(PATHS.environments, `${envName}.json`);
    const config = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    const apps = (config.apps ?? {}) as Record<string, unknown>;
    if (apps[id]) {
      kept.push(`config/environments/${envName}.json (apps.${id})`);
      continue;
    }
    apps[id] = {
      displayName: name,
      enabled: false,
      baseUrl: `https://${id}.${envName}.example.test`,
      apiBaseUrl: `https://${id}-api.${envName}.example.test`,
      healthPath: '/',
      requiredSecrets: personas.map((p) => `${prefix}_${p.toUpperCase().replace(/-/g, '_')}_PASSWORD`),
      testIdAttribute: 'data-testid',
    };
    // Keep "apps" right after the description, where people look for it.
    const ordered: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(config)) {
      if (k === 'apps') continue;
      ordered[k] = v;
      if (k === 'description') ordered.apps = apps;
    }
    ordered.apps ??= apps;
    fs.writeFileSync(file, `${JSON.stringify(ordered, null, 2)}\n`, 'utf8');
    created.push(`config/environments/${envName}.json (apps.${id}, disabled)`);
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  sourceFiles(options);
  testFiles(options);
  dataAndConfig(options);
  console.log(`\nApp '${options.id}' (${options.name}, scenario code ${options.code})`);
  for (const f of created) console.log(`  + ${f}`);
  for (const f of kept) console.log(`  = ${f} (exists, kept)`);
  console.log(`
Next steps:
  1. Set baseUrl / apiBaseUrl and "enabled": true for '${options.id}' in config/environments/<env>.json.
  2. Put the persona usernames in tests/data/<env>/${options.id}.json and add the password secrets
     (${options.personas.map((p) => `${envPrefix(options.id)}_${p.toUpperCase().replace(/-/g, '_')}_PASSWORD`).join(', ')}) to your secrets file.
  3. Align the locators in src/apps/${options.id}/pages with the app, then run:
     npm run pw -- --project=${options.id}-chromium
`);
}

main();
