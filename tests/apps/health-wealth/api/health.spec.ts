import { expect, test } from '@apps/health-wealth/fixture';

test.describe('Health and Wealth API', { tag: ['@health-wealth', '@api'] }, () => {
  test(
    'health endpoint reports the service is up',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: 'HW-A1' } },
    async ({ healthWealthApi }) => {
      const health = await healthWealthApi.health();
      expect(health.status).toMatch(/up|ok|healthy/i);
    },
  );
});
