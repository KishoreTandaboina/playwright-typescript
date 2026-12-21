import { expect, test } from '@apps/retirement/fixture';

/**
 * Starting point for the Playwright AI agents (planner, generator, healer): opens Retirement signed in as
 * 'member'. Agents explore the app from here and write plans to tests/plans and tests to tests/apps/retirement.
 */
test.use({ persona: 'member' });

test('seed: member home page', { tag: '@retirement' }, async ({ homePage }) => {
  await homePage.open();
  await expect(homePage.heading).toBeVisible();
});
