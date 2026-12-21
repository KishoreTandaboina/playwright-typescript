import { expect, test } from '@apps/retirement/fixture';

test.describe('Retirement Benefits accessibility, signed out', { tag: ['@retirement', '@a11y'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'RET-X1' } },
    async ({ signInPage, a11y }) => {
      await signInPage.open();
      expect((await a11y('retirement sign-in')).blocking).toEqual([]);
    },
  );
});

test.describe('Retirement Benefits accessibility', { tag: ['@retirement', '@a11y'] }, () => {
  test(
    'home page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'RET-X2' } },
    async ({ homePage, a11y }) => {
      await homePage.open();
      expect((await a11y('retirement home')).blocking).toEqual([]);
    },
  );
});
