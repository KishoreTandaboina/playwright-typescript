import type { APIRequestContext } from '@playwright/test';
import { expect, test as setup } from '@fixtures';
import { withRetry } from '@utils/retry';

/**
 * Runs first for every app (<app>-health project): fails fast with one clear message when the app or its API is
 * down, instead of letting every test time out. Disabled apps are skipped by the appGuard fixture.
 */
async function statusOf(
  request: APIRequestContext,
  url: string,
  what: string,
  envName: string,
): Promise<number> {
  return withRetry(
    async () => {
      const response = await request.get(url, { timeout: 15_000, failOnStatusCode: false, maxRedirects: 5 });
      if (response.status() >= 500) throw new Error(`HTTP ${response.status()}`);
      return response.status();
    },
    { attempts: 3, baseDelayMs: 2000 },
  ).catch((error: Error) => {
    throw new Error(
      `${what} at ${url} is not reachable (${error.message}). ` +
        `Check the URL in config/environments/${envName}.json, VPN and proxy settings.`,
    );
  });
}

setup('web application is reachable', async ({ request, app, appSettings, env }) => {
  const url = new URL(appSettings.healthPath, appSettings.baseUrl).toString();
  expect(await statusOf(request, url, `${app} web application`, env.name)).toBeLessThan(500);
});

setup('API is reachable', async ({ request, app, appSettings, env }) => {
  setup.skip(!appSettings.apiBaseUrl, `${app} has no apiBaseUrl`);
  expect(await statusOf(request, appSettings.apiBaseUrl ?? '', `${app} API`, env.name)).toBeLessThan(500);
});
