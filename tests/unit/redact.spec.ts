import { expect, test } from '@playwright/test';
import { clearRegisteredSecrets, MASK, redact, redactObject, registerSecret } from '@utils/redact';

test.describe('redact', () => {
  test.afterEach(() => clearRegisteredSecrets());

  test('masks registered secret values anywhere in text', () => {
    registerSecret('s3cr3t-Value!');
    expect(redact('login failed for s3cr3t-Value! at step 2')).toBe(`login failed for ${MASK} at step 2`);
  });

  test('masks secret shapes without registration', () => {
    const out = redact(
      'Authorization: Bearer abc.def.ghi password=hunter22 {"apiKey":"k-123456"} https://bob:pa55@host/x AccountKey=abcd1234== eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2Q', // secret-scan: ignore
    );
    for (const leaked of ['abc.def.ghi', 'hunter22', 'k-123456', 'pa55', 'abcd1234', 'SflKxwRJSMeKKF2Q'])
      expect(out).not.toContain(leaked);
    expect(out).toContain('https://bob:');
  });

  test('masks secret-named keys in objects, keeps other values', () => {
    expect(
      // secret-scan: ignore-next-line
      redactObject({ user: 'ann', password: 'x-long-pass', nested: { clientSecret: 'zzzz', count: 3 } }),
    ).toEqual({
      user: 'ann',
      password: MASK,
      nested: { clientSecret: MASK, count: 3 },
    });
  });

  test('ignores very short values to avoid masking common text', () => {
    registerSecret('ab');
    expect(redact('about')).toBe('about');
  });
});
