import { test as base, expect } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { RetirementApi } from './api/retirement.api';
import { RetirementDataSchema } from './retirement.types';
import { RetirementHomePage } from './pages/home.page';
import { RetirementSignInPage } from './pages/sign-in.page';

interface RetirementFixtures {
  signInPage: RetirementSignInPage;
  homePage: RetirementHomePage;
  retirementApi: RetirementApi;
  retirementData: ReturnType<typeof RetirementDataSchema.parse>;
}

/**
 * Test API of Retirement Benefits: `import { test, expect } from '@apps/retirement/fixture'` in tests/apps/retirement. Adds the
 * app's page objects, API client and test data to the shared fixtures (persona, account, clients, api, log, data).
 * Register every new page object here; specs never construct page objects themselves.
 */
export const test = base.extend<RetirementFixtures>({
  signInPage: async ({ page, log }, use) => use(new RetirementSignInPage(page, log)),
  homePage: async ({ page, log }, use) => use(new RetirementHomePage(page, log)),
  retirementApi: async ({ api }, use) => use(new RetirementApi(api)),
  retirementData: async ({}, use) => use(loadTestData('retirement', RetirementDataSchema)),
});

export { expect };
