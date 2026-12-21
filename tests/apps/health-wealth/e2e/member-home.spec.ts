import { expect, test } from '@apps/health-wealth/fixture';

test.describe('Health and Wealth member home', { tag: '@health-wealth' }, () => {
  test.use({ persona: 'member' });

  test(
    'member sees their own name and client after sign-in',
    { tag: ['@smoke', '@critical'], annotation: { type: 'scenario', description: 'HW-E1' } },
    async ({ homePage, account, clients }) => {
      const user = account();

      await test.step('open the home page with the saved session', async () => {
        await homePage.open();
      });

      await test.step('the header shows the user and their client from the shared client data', async () => {
        await expect(homePage.header.userName).toContainText(user.displayName);
        await expect(homePage.header.clientName).toHaveText(clients.client(user.clientId ?? '').name);
      });
    },
  );

  test(
    'home page loads within the performance budget',
    { tag: ['@perf', '@regression'], annotation: { type: 'scenario', description: 'HW-E2' } },
    async ({ homePage, webVitals, env }) => {
      await homePage.open();
      const vitals = await webVitals('health-wealth home');
      expect(vitals.lcpMs ?? 0).toBeLessThanOrEqual(env.performance.lcpBudgetMs);
    },
  );
});

test.describe('Health and Wealth admin home', { tag: '@health-wealth' }, () => {
  test.use({ persona: 'admin' });

  test(
    'admin lands on the home page with their own session',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'HW-E3' } },
    async ({ homePage, account }) => {
      await homePage.open();
      await expect(homePage.header.userName).toContainText(account().displayName);
    },
  );
});
