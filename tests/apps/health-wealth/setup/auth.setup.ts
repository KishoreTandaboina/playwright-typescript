import { expect, test as setup } from '@apps/health-wealth/fixture';
import { storageStatePath } from '@fixtures';
import { loadTestData } from '@utils/test-data-loader';
import { HealthWealthDataSchema } from '@apps/health-wealth/health-wealth.types';

/**
 * Signs every Health and Wealth persona in once and saves the session to results/.auth/health-wealth--<persona>.json.
 * Tests then start signed in as their persona (test.use({ persona })) without repeating the login.
 */
const { personas } = loadTestData('health-wealth', HealthWealthDataSchema);

for (const persona of Object.keys(personas)) {
  setup(`sign in as ${persona}`, async ({ page, signInPage, homePage, account }) => {
    await signInPage.open();
    await signInPage.signIn(account(persona));
    await homePage.waitForReady();
    await expect(homePage.heading).toBeVisible();
    await page.context().storageState({ path: storageStatePath('health-wealth', persona) });
  });
}
