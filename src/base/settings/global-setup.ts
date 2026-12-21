import type { FullConfig } from '@playwright/test';
import { enabledAppIds, loadEnvConfig, selectedAppIds } from '@settings/environment';
import { getSecrets, loadKeyVaultSecrets } from '@settings/secrets';
import { getLogger } from '@utils/logger';

/**
 * Runs once in the main process before any worker starts:
 * 1. validates the environment settings;
 * 2. enforces the RUN confirmation for protected environments (cannot be bypassed by calling playwright directly);
 * 3. loads secrets from Azure Key Vault into the environment, which workers inherit;
 * 4. reports missing secret names (never values).
 */
export default async function globalSetup(_config: FullConfig): Promise<void> {
  const log = getLogger('setup');
  const env = loadEnvConfig();
  const enabled = enabledAppIds(env);
  const disabled = selectedAppIds(env).filter((id) => !enabled.includes(id));
  log.info(
    `Environment '${env.name}' | run ${process.env.E2E_RUN_ID} | apps enabled: ${enabled.join(', ') || 'none'}` +
      (disabled.length ? ` | disabled (tests skipped): ${disabled.join(', ')}` : ''),
  );

  if (env.requireConfirmation && process.env.E2E_CONFIRM !== 'RUN') {
    throw new Error(
      `Environment '${env.name}' requires confirmation. Start the run with the launcher and type RUN, ` +
        `or pass --confirm RUN (sets E2E_CONFIRM=RUN) for unattended runs. Only test systems you are authorized to test.`,
    );
  }

  if (env.keyVaultUrl) {
    try {
      const loaded = await loadKeyVaultSecrets(env);
      if (loaded.length) log.info(`Loaded ${loaded.length} secret(s) from Key Vault: ${loaded.join(', ')}`);
    } catch (error) {
      log.warn(`Key Vault ${env.keyVaultUrl} not used: ${(error as Error).message}`);
    }
  }

  const secrets = getSecrets(env);
  for (const warning of secrets.source.warnings) log.warn(warning);
  const missing = secrets.missing();
  if (missing.length) {
    log.warn(
      `Missing secrets for '${env.name}': ${missing.join(', ')}. Tests that need them will fail with instructions. File: ${secrets.source.file}`,
    );
  }
}
