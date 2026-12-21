import { expect, test } from '@apps/retirement/fixture';

test.describe('Retirement Benefits visual', { tag: ['@retirement', '@visual'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page matches the baseline',
    { annotation: { type: 'scenario', description: 'RET-V1' } },
    async ({ signInPage, page }) => {
      await signInPage.open();
      // First run creates the baseline (npm run pw -- --project=retirement-visual --update-snapshots); review it before committing.
      await expect(page).toHaveScreenshot('sign-in.png', { fullPage: true });
    },
  );
});
