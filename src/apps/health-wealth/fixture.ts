import { test as base, expect } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { HealthWealthApi } from './api/health-wealth.api';
import { HealthWealthDataSchema } from './health-wealth.types';
import { HealthWealthHomePage } from './pages/home.page';
import { HealthWealthSignInPage } from './pages/sign-in.page';

interface HealthWealthFixtures {
  signInPage: HealthWealthSignInPage;
  homePage: HealthWealthHomePage;
  healthWealthApi: HealthWealthApi;
  healthWealthData: ReturnType<typeof HealthWealthDataSchema.parse>;
}

/**
 * Test API of Health and Wealth: `import { test, expect } from '@apps/health-wealth/fixture'` in tests/apps/health-wealth. Adds the
 * app's page objects, API client and test data to the shared fixtures (persona, account, clients, api, log, data).
 * Register every new page object here; specs never construct page objects themselves.
 */
export const test = base.extend<HealthWealthFixtures>({
  signInPage: async ({ page, log }, use) => use(new HealthWealthSignInPage(page, log)),
  homePage: async ({ page, log }, use) => use(new HealthWealthHomePage(page, log)),
  healthWealthApi: async ({ api }, use) => use(new HealthWealthApi(api)),
  healthWealthData: async ({}, use) => use(loadTestData('health-wealth', HealthWealthDataSchema)),
});

export { expect };
