import { expect, test } from '@apps/surveys/fixture';

test.describe('Surveys visual', { tag: ['@surveys', '@visual'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page matches the baseline',
    { annotation: { type: 'scenario', description: 'SUR-V1' } },
    async ({ signInPage, page }) => {
      await signInPage.open();
      // First run creates the baseline (npm run pw -- --project=surveys-visual --update-snapshots); review it before committing.
      await expect(page).toHaveScreenshot('sign-in.png', { fullPage: true });
    },
  );
});
