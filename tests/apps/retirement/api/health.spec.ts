import { expect, test } from '@apps/retirement/fixture';

test.describe('Retirement Benefits API', { tag: ['@retirement', '@api'] }, () => {
  test(
    'health endpoint reports the service is up',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: 'RET-A1' } },
    async ({ retirementApi }) => {
      const health = await retirementApi.health();
      expect(health.status).toMatch(/up|ok|healthy/i);
    },
  );
});
