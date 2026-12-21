import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { PATHS, runtimeEnv } from '@utils/env';

const ROOT = PATHS.root;
export const PROJECT_ROOT = ROOT;
export const ENV_DIR = PATHS.environments;
const ENV_NAME = /^[a-z][a-z0-9-]{0,31}$/;
const SECRET_KEY = /^[A-Z][A-Z0-9_]{1,63}$/;
/** Application ids: lowercase, digits and dashes, e.g. health-wealth. Used in folders, project names and reports. */
export const APP_ID = /^[a-z][a-z0-9-]{1,30}$/;

const positiveMs = z.number().int().positive();

/** One application under test in one environment. */
export const AppSettingsSchema = z.strictObject({
  displayName: z.string().min(1),
  /** Disabled apps keep their tests listed, but every test is skipped with a reason (no URLs or access yet). */
  enabled: z.boolean().default(false),
  baseUrl: z.url(),
  /** REST API of the application, if it has one; its api project is skipped otherwise. */
  apiBaseUrl: z.url().optional(),
  /** Path the health check calls, relative to baseUrl. */
  healthPath: z.string().startsWith('/').default('/'),
  /** Secret NAMES this app's tests need (persona passwords, API keys). */
  requiredSecrets: z.array(z.string().regex(SECRET_KEY)).default([]),
  /** Attribute that getByTestId() matches in this app, e.g. data-testid or data-test. */
  testIdAttribute: z.string().min(1).default('data-testid'),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

/** Environment settings are data: they are validated, and unknown keys are rejected to catch typos early. */
export const EnvConfigSchema = z.strictObject({
  name: z.string().regex(ENV_NAME),
  description: z.string().default(''),
  /** The client's applications under test, keyed by app id. */
  apps: z
    .record(z.string().regex(APP_ID, 'app ids are lowercase letters, digits and -'), AppSettingsSchema)
    .default({}),
  requireConfirmation: z.boolean().default(false),
  allowDestructive: z.boolean().default(false),
  secretsNamespace: z
    .string()
    .regex(/^[A-Za-z0-9_.-]{1,64}$/)
    .default('e2e'),
  /** Secret NAMES needed by every app (shared service accounts); per-app secrets go in apps.<id>.requiredSecrets. */
  requiredSecrets: z.array(z.string().regex(SECRET_KEY)).default([]),
  keyVaultUrl: z.url().optional(),
  retries: z.number().int().min(0).max(5).default(0),
  workers: z.union([z.number().int().positive(), z.string().regex(/^\d{1,3}%$/)]).optional(),
  timeouts: z
    .strictObject({
      test: positiveMs.default(60_000),
      expect: positiveMs.default(10_000),
      action: positiveMs.default(15_000),
      navigation: positiveMs.default(30_000),
    })
    .prefault({}),
  ignoreHTTPSErrors: z.boolean().default(false),
  locale: z.string().default('en-US'),
  timezoneId: z.string().default('UTC'),
  extraHTTPHeaders: z.record(z.string(), z.string()).default({}),
  failOnConsoleErrors: z.boolean().default(false),
  a11y: z
    .strictObject({
      tags: z.array(z.string()).default(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']),
      failOnImpact: z.array(z.enum(['minor', 'moderate', 'serious', 'critical'])).default(['critical']),
      knownIssues: z.array(z.string()).default([]),
    })
    .prefault({}),
  performance: z
    .strictObject({
      lcpBudgetMs: positiveMs.default(2500),
      loadBudgetMs: positiveMs.default(4000),
    })
    .prefault({}),
});

export type EnvConfig = z.infer<typeof EnvConfigSchema>;

export function currentEnvName(): string {
  const name = runtimeEnv().TEST_ENV;
  if (!ENV_NAME.test(name)) throw new Error(`TEST_ENV '${name}' is not a valid environment name.`);
  return name;
}

export function listEnvironments(): string[] {
  if (!fs.existsSync(ENV_DIR)) return [];
  return fs
    .readdirSync(ENV_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''));
}

export function parseEnvConfig(raw: unknown, source = 'environment config'): EnvConfig {
  const result = EnvConfigSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid ${source}:\n${issues}`);
  }
  return result.data;
}

let cached: EnvConfig | undefined;

export function loadEnvConfig(name = currentEnvName()): EnvConfig {
  if (cached && cached.name === name) return cached;
  const file = path.join(ENV_DIR, `${name}.json`);
  const rel = path.relative(ROOT, file);
  if (!fs.existsSync(file)) {
    throw new Error(
      `No settings for environment '${name}'. Create ${rel} (available: ${listEnvironments().join(', ') || 'none'}).`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  delete raw.$schema;
  delete raw._help;
  const config = parseEnvConfig(raw, rel);
  if (config.name !== name) throw new Error(`${rel}: "name" must be '${name}'.`);
  // Point one app at another deployment (for example a pull-request build) without editing files:
  // <APP_PREFIX>_BASE_URL / <APP_PREFIX>_API_BASE_URL, e.g. HEALTH_WEALTH_BASE_URL.
  for (const [id, app] of Object.entries(config.apps)) {
    const base = process.env[`${envPrefix(id)}_BASE_URL`];
    const api = process.env[`${envPrefix(id)}_API_BASE_URL`];
    if (base) app.baseUrl = z.url().parse(base);
    if (api) app.apiBaseUrl = z.url().parse(api);
  }
  const vars = runtimeEnv();
  if (vars.KEY_VAULT_URL) config.keyVaultUrl = vars.KEY_VAULT_URL;
  cached = config;
  return config;
}

/** Prefix for an app's environment variables and secret names: health-wealth -> HEALTH_WEALTH. */
export function envPrefix(appId: string): string {
  return appId.toUpperCase().replace(/-/g, '_');
}

/**
 * The app ids a run covers: every app in the environment file, narrowed by E2E_APPS (comma-separated) when set.
 * Disabled apps are included, so their tests are listed and reported as skipped rather than silently missing.
 */
export function selectedAppIds(env: EnvConfig): string[] {
  const all = Object.keys(env.apps);
  const filter = runtimeEnv().E2E_APPS;
  if (!filter?.length) return all;
  const unknown = filter.filter((id) => !all.includes(id));
  if (unknown.length) {
    throw new Error(
      `E2E_APPS names unknown app(s): ${unknown.join(', ')}. Apps in '${env.name}': ${all.join(', ') || 'none'}.`,
    );
  }
  return all.filter((id) => filter.includes(id));
}

export function enabledAppIds(env: EnvConfig): string[] {
  return selectedAppIds(env).filter((id) => env.apps[id]?.enabled);
}

export function appSettings(env: EnvConfig, appId: string): AppSettings {
  const app = env.apps[appId];
  if (!app)
    throw new Error(
      `App '${appId}' is not defined in config/environments/${env.name}.json (apps: ${Object.keys(env.apps).join(', ') || 'none'}).`,
    );
  return app;
}

/** Secret names this run needs: the shared ones plus those of every enabled, selected app. */
export function requiredSecretNames(env: EnvConfig): string[] {
  return [
    ...new Set([
      ...env.requiredSecrets,
      ...enabledAppIds(env).flatMap((id) => env.apps[id]?.requiredSecrets ?? []),
    ]),
  ];
}
