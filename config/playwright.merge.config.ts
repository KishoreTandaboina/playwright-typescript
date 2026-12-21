import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { PATHS } from '@utils/env';
import { reporters } from './playwright.config';
import { loadEnvConfig } from '@settings/environment';
import { ensureRunId, runDir } from '@reporting/run-context';

/**
 * Used by `npm run merge-reports` after sharded CI runs: merges the shards' blob reports into one
 * HTML/JUnit/JSON/Allure/Excel report set and applies the quality gate to the combined results.
 */
const env = loadEnvConfig();
const RUN_DIR = runDir(ensureRunId(env.name));

export default defineConfig({
  testDir: path.join(PATHS.root, 'tests'),
  reporter: reporters(RUN_DIR),
});
