import { expect, test } from '@apps/scoping/fixture';

test.describe('Scoping accessibility, signed out', { tag: ['@scoping', '@a11y'] }, () => {
  test.use({ persona: null });

  test(
    'sign-in page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'SCO-X1' } },
    async ({ signInPage, a11y }) => {
      await signInPage.open();
      expect((await a11y('scoping sign-in')).blocking).toEqual([]);
    },
  );
});

test.describe('Scoping accessibility', { tag: ['@scoping', '@a11y'] }, () => {
  test(
    'home page has no blocking accessibility violations',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'SCO-X2' } },
    async ({ homePage, a11y }) => {
      await homePage.open();
      expect((await a11y('scoping home')).blocking).toEqual([]);
    },
  );
});
