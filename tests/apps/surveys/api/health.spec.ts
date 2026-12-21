import { expect, test } from '@apps/surveys/fixture';

test.describe('Surveys API', { tag: ['@surveys', '@api'] }, () => {
  test(
    'health endpoint reports the service is up',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: 'SUR-A1' } },
    async ({ surveysApi }) => {
      const health = await surveysApi.health();
      expect(health.status).toMatch(/up|ok|healthy/i);
    },
  );
});
