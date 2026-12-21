import { expect, test } from '@apps/health-wealth/fixture';

test.describe('Health and Wealth accessibility, signed out', { tag: ['@health-wealth', '@a11y'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'HW-X1' } },
    async ({ signInPage, a11y }) => {
      await signInPage.open();
      expect((await a11y('health-wealth sign-in')).blocking).toEqual([]);
    },
  );
});

test.describe('Health and Wealth accessibility', { tag: ['@health-wealth', '@a11y'] }, () => {
  test(
    'home page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'HW-X2' } },
    async ({ homePage, a11y }) => {
      await homePage.open();
      expect((await a11y('health-wealth home')).blocking).toEqual([]);
    },
  );
});
