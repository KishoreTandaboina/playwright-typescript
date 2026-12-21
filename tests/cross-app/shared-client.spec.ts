import { expect, test } from '@apps/cross-app.fixture';

/**
 * Journeys that span the client's applications. Each app is opened in its own browser context with the persona's
 * saved session, so one test can check that shared client data is consistent across apps.
 */
test.describe('shared client data across apps', { tag: ['@cross-app'] }, () => {
  test(
    'member sees the same client in health and wealth and in retirement',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'XA-E1' } },
    async ({ openApp, clients }) => {
      const healthWealth = await openApp('health-wealth', 'member');
      const retirement = await openApp('retirement', 'member');

      await test.step('both apps show the member the same client', async () => {
        await healthWealth.home.open();
        await retirement.home.open();
        const client = clients.client('acme-insurance').name;
        await expect(healthWealth.home.header.clientName).toHaveText(client);
        await expect(retirement.home.header.clientName).toHaveText(client);
      });
    },
  );
});
