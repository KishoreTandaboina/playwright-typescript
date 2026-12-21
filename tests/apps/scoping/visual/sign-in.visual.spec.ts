import { expect, test } from '@apps/scoping/fixture';

test.describe('Scoping visual', { tag: ['@scoping', '@visual'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page matches the baseline',
    { annotation: { type: 'scenario', description: 'SCO-V1' } },
    async ({ signInPage, page }) => {
      await signInPage.open();
      // First run creates the baseline (npm run pw -- --project=scoping-visual --update-snapshots); review it before committing.
      await expect(page).toHaveScreenshot('sign-in.png', { fullPage: true });
    },
  );
});
