import path from 'node:path';
import { PATHS } from '@utils/env';

/**
 * Signed-in browser state for one persona of one app, saved by tests/apps/<app>/setup/auth.setup.ts
 * (results/.auth, git-ignored). Each app and persona has its own file, so sessions never leak between apps or users.
 */
export function storageStatePath(appId: string, persona: string): string {
  return path.join(PATHS.auth, `${appId}--${persona}.json`);
}

/** Browser state for signed-out tests. */
export const SIGNED_OUT = { cookies: [], origins: [] };
