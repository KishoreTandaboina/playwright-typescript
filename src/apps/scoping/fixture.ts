import { test as base, expect } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { ScopingApi } from './api/scoping.api';
import { ScopingDataSchema } from './scoping.types';
import { ScopingHomePage } from './pages/home.page';
import { ScopingSignInPage } from './pages/sign-in.page';

interface ScopingFixtures {
  signInPage: ScopingSignInPage;
  homePage: ScopingHomePage;
  scopingApi: ScopingApi;
  scopingData: ReturnType<typeof ScopingDataSchema.parse>;
}

/**
 * Test API of Scoping: `import { test, expect } from '@apps/scoping/fixture'` in tests/apps/scoping. Adds the
 * app's page objects, API client and test data to the shared fixtures (persona, account, clients, api, log, data).
 * Register every new page object here; specs never construct page objects themselves.
 */
export const test = base.extend<ScopingFixtures>({
  signInPage: async ({ page, log }, use) => use(new ScopingSignInPage(page, log)),
  homePage: async ({ page, log }, use) => use(new ScopingHomePage(page, log)),
  scopingApi: async ({ api }, use) => use(new ScopingApi(api)),
  scopingData: async ({}, use) => use(loadTestData('scoping', ScopingDataSchema)),
});

export { expect };
