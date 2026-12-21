import { expect, test } from '@apps/scoping/fixture';

test.describe('Scoping API', { tag: ['@scoping', '@api'] }, () => {
  test(
    'health endpoint reports the service is up',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: 'SCO-A1' } },
    async ({ scopingApi }) => {
      const health = await scopingApi.health();
      expect(health.status).toMatch(/up|ok|healthy/i);
    },
  );
});
