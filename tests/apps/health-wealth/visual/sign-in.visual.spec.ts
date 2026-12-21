import { expect, test } from '@apps/health-wealth/fixture';

test.describe('Health and Wealth visual', { tag: ['@health-wealth', '@visual'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page matches the baseline',
    { annotation: { type: 'scenario', description: 'HW-V1' } },
    async ({ signInPage, page }) => {
      await signInPage.open();
      // First run creates the baseline (npm run pw -- --project=health-wealth-visual --update-snapshots); review it before committing.
      await expect(page).toHaveScreenshot('sign-in.png', { fullPage: true });
    },
  );
});
