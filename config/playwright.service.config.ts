import { DefaultAzureCredential } from '@azure/identity';
import { createAzurePlaywrightConfig, ServiceOS } from '@azure/playwright';
import { defineConfig } from '@playwright/test';
import config from './playwright.config';

/**
 * Runs the same suite on cloud-hosted browsers in Azure Playwright Workspaces, for high parallelism
 * without local browser infrastructure. Needs PLAYWRIGHT_SERVICE_URL (from the workspace in the Azure portal)
 * and an Azure sign-in (az login locally; workload identity / service connection in CI).
 *
 *   npm run test:azure -- --project=*-chromium
 */
export default defineConfig(
  config,
  createAzurePlaywrightConfig(config, {
    os: ServiceOS.LINUX,
    connectTimeout: 3 * 60 * 1000,
    // Lets cloud browsers reach applications on this machine's loopback, for example a local dev server.
    exposeNetwork: '<loopback>',
    credential: new DefaultAzureCredential(),
  }),
);
