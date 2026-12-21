import { expect, test } from '@apps/health-wealth/fixture';

/**
 * Starting point for the Playwright AI agents (planner, generator, healer): opens Health Wealth signed in as
 * 'member'. Agents explore the app from here and write plans to tests/plans and tests to tests/apps/health-wealth.
 */
test.use({ persona: 'member' });

test('seed: member home page', { tag: '@health-wealth' }, async ({ homePage }) => {
  await homePage.open();
  await expect(homePage.heading).toBeVisible();
});
