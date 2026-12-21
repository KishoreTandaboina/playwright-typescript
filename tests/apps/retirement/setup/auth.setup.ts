import { expect, test as setup } from '@apps/retirement/fixture';
import { storageStatePath } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { RetirementDataSchema } from '@apps/retirement/retirement.types';

/**
 * Signs every Retirement Benefits persona in once and saves the session to results/.auth/retirement--<persona>.json.
 * Tests then start signed in as their persona (test.use({ persona })) without repeating the login.
 */
const { personas } = loadTestData('retirement', RetirementDataSchema);

for (const persona of Object.keys(personas)) {
  setup(`sign in as ${persona}`, async ({ page, signInPage, homePage, account }) => {
    await signInPage.open();
    await signInPage.signIn(account(persona));
    await homePage.waitForReady();
    await expect(homePage.heading).toBeVisible();
    await page.context().storageState({ path: storageStatePath('retirement', persona) });
  });
}
