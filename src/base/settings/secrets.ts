import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import { PATHS } from '@utils/env';
import { PROJECT_ROOT, requiredSecretNames, type EnvConfig } from './environment';
import { registerSecret, registerSecretsFromEnv } from '@utils/redact';

export interface SecretsSource {
  file: string;
  fileExists: boolean;
  /** Names (never values) of the secrets found, by source. */
  fromFile: string[];
  fromEnvironment: string[];
  warnings: string[];
}

/**
 * The private secrets file for an environment, kept outside the repository:
 * PW_SECRETS_FILE, else <PW_SECRETS_DIR or ~/.pw-secrets>/<namespace>.<env>.secrets.env
 */
export function secretsFilePath(env: Pick<EnvConfig, 'name' | 'secretsNamespace'>): string {
  if (process.env.PW_SECRETS_FILE) return path.resolve(process.env.PW_SECRETS_FILE);
  const dir = process.env.PW_SECRETS_DIR ?? path.join(os.homedir(), '.pw-secrets');
  return path.join(dir, `${env.secretsNamespace}.${env.name}.secrets.env`);
}

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** Secrets are read from environment variables (CI, Key Vault in global setup) first, then from the private file. */
export class Secrets {
  private readonly values = new Map<string, string>();
  readonly source: SecretsSource;

  constructor(private readonly env: EnvConfig) {
    const file = secretsFilePath(env);
    const source: SecretsSource = {
      file,
      fileExists: fs.existsSync(file),
      fromFile: [],
      fromEnvironment: [],
      warnings: [],
    };
    if (isInside(file, PATHS.results)) {
      throw new Error(`Secrets file ${file} is inside the results folder. Move it outside the repository.`);
    }
    if (isInside(file, PROJECT_ROOT)) {
      source.warnings.push(
        `Secrets file ${file} is inside the repository; keep it outside so it can never be committed.`,
      );
    }
    if (source.fileExists) {
      const parsed = dotenv.parse(fs.readFileSync(file));
      for (const [name, value] of Object.entries(parsed)) {
        if (value && !value.startsWith('REPLACE_ME')) {
          this.values.set(name, value);
          source.fromFile.push(name);
        }
      }
      if (process.platform !== 'win32') {
        const mode = fs.statSync(file).mode & 0o077;
        if (mode !== 0)
          source.warnings.push(`Secrets file ${file} is readable by other users; run chmod 600 on it.`);
      }
    }
    for (const name of requiredSecretNames(env)) {
      const value = process.env[name];
      if (value) {
        this.values.set(name, value);
        source.fromEnvironment.push(name);
      }
    }
    for (const value of this.values.values()) registerSecret(value);
    registerSecretsFromEnv();
    this.source = source;
  }

  has(name: string): boolean {
    return this.values.has(name) || !!process.env[name];
  }

  /** Returns a secret or throws an error that names the missing key and where to put it, never a value. */
  get(name: string): string {
    const value = this.values.get(name) ?? process.env[name];
    if (!value) {
      throw new Error(
        `Secret '${name}' is not set for environment '${this.env.name}'. Add ${name}=... to ${this.source.file} ` +
          `(create it with scripts/New-SecretsFile.ps1 or scripts/new-secrets-file.sh) or set the ${name} environment variable.`,
      );
    }
    return value;
  }

  missing(): string[] {
    return requiredSecretNames(this.env).filter((name) => !this.has(name));
  }
}

let cached: Secrets | undefined;

export function getSecrets(env: EnvConfig): Secrets {
  if (!cached) cached = new Secrets(env);
  return cached;
}

/** Key Vault secret names cannot contain underscores: APP_PASSWORD is stored as app-password. */
export function keyVaultName(name: string): string {
  return name.toLowerCase().replace(/_/g, '-');
}

/**
 * Loads required secrets from Azure Key Vault into process.env (only those not already set), using
 * DefaultAzureCredential: managed identity / workload identity in CI, Azure CLI or VS Code sign-in locally.
 * Runs once in global setup; workers inherit the environment.
 */
export async function loadKeyVaultSecrets(env: EnvConfig): Promise<string[]> {
  if (!env.keyVaultUrl) return [];
  const pending = requiredSecretNames(env).filter((name) => !process.env[name]);
  if (!pending.length) return [];
  const { DefaultAzureCredential } = await import('@azure/identity');
  const { SecretClient } = await import('@azure/keyvault-secrets');
  const client = new SecretClient(env.keyVaultUrl, new DefaultAzureCredential());
  const loaded: string[] = [];
  for (const name of pending) {
    try {
      const secret = await client.getSecret(keyVaultName(name));
      if (secret.value) {
        process.env[name] = secret.value;
        registerSecret(secret.value);
        loaded.push(name);
      }
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'error';
      if (code !== 'SecretNotFound')
        throw new Error(`Key Vault read failed for '${name}' (${code}).`, { cause: error });
    }
  }
  return loaded;
}
