/**
 * The shared test API: `import { test, expect } from '@fixtures'` for tests that are not tied to one app
 * (cross-app journeys, framework checks). Each app has its own entry point that adds its page objects and
 * API client: `import { test, expect } from '@apps/<app>/fixture'`.
 */
export { test, expect } from './base.fixture';
export { SIGNED_OUT, storageStatePath } from '@settings/constants';
