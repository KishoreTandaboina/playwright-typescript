import { test as base, expect } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { SurveysApi } from './api/surveys.api';
import { SurveysDataSchema } from './surveys.types';
import { SurveysHomePage } from './pages/home.page';
import { SurveysSignInPage } from './pages/sign-in.page';

interface SurveysFixtures {
  signInPage: SurveysSignInPage;
  homePage: SurveysHomePage;
  surveysApi: SurveysApi;
  surveysData: ReturnType<typeof SurveysDataSchema.parse>;
}

/**
 * Test API of Surveys: `import { test, expect } from '@apps/surveys/fixture'` in tests/apps/surveys. Adds the
 * app's page objects, API client and test data to the shared fixtures (persona, account, clients, api, log, data).
 * Register every new page object here; specs never construct page objects themselves.
 */
export const test = base.extend<SurveysFixtures>({
  signInPage: async ({ page, log }, use) => use(new SurveysSignInPage(page, log)),
  homePage: async ({ page, log }, use) => use(new SurveysHomePage(page, log)),
  surveysApi: async ({ api }, use) => use(new SurveysApi(api)),
  surveysData: async ({}, use) => use(loadTestData('surveys', SurveysDataSchema)),
});

export { expect };
