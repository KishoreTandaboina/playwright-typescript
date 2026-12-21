import { expect, test } from '@apps/surveys/fixture';

test.describe('Surveys accessibility, signed out', { tag: ['@surveys', '@a11y'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'SUR-X1' } },
    async ({ signInPage, a11y }) => {
      await signInPage.open();
      expect((await a11y('surveys sign-in')).blocking).toEqual([]);
    },
  );
});

test.describe('Surveys accessibility', { tag: ['@surveys', '@a11y'] }, () => {
  test(
    'home page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'SUR-X2' } },
    async ({ homePage, a11y }) => {
      await homePage.open();
      expect((await a11y('surveys home')).blocking).toEqual([]);
    },
  );
});
