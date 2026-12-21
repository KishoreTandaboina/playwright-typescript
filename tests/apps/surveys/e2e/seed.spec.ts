import { expect, test } from '@apps/surveys/fixture';

/**
 * Starting point for the Playwright AI agents (planner, generator, healer): opens Surveys signed in as
 * 'member'. Agents explore the app from here and write plans to tests/plans and tests to tests/apps/surveys.
 */
test.use({ persona: 'member' });

test('seed: member home page', { tag: '@surveys' }, async ({ homePage }) => {
  await homePage.open();
  await expect(homePage.heading).toBeVisible();
});
