import { expect, test } from '@apps/retirement/fixture';

test.describe('Retirement Benefits sign-in', { tag: '@retirement' }, () => {
  test.use({ persona: null });

  test.beforeEach(async ({ signInPage }) => {
    await signInPage.open();
  });

  test(
    'sign-in page asks for username and password',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: 'RET-U1' } },
    async ({ signInPage }) => {
      await expect(signInPage.username).toBeVisible();
      await expect(signInPage.password).toBeVisible();
      await expect(signInPage.submit).toBeEnabled();
    },
  );

  test(
    'wrong password is rejected with an error and no session',
    { tag: ['@regression'], annotation: { type: 'scenario', description: 'RET-U2' } },
    async ({ signInPage, account, data }) => {
      await signInPage.signInWithWrongPassword(account('member').username, data.uniqueId('wrong'));
      await expect(signInPage.error).toBeVisible();
      await expect(signInPage.submit).toBeVisible();
    },
  );
});
