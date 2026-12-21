import { expect, test } from '@apps/scoping/fixture';

/**
 * Starting point for the Playwright AI agents (planner, generator, healer): opens Scoping signed in as
 * 'member'. Agents explore the app from here and write plans to tests/plans and tests to tests/apps/scoping.
 */
test.use({ persona: 'member' });

test('seed: member home page', { tag: '@scoping' }, async ({ homePage }) => {
  await homePage.open();
  await expect(homePage.heading).toBeVisible();
});
