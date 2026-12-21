import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

/** Repository root. Every path is anchored here, so commands work from any working directory. */
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const CONFIG_DIR = path.join(PROJECT_ROOT, 'config');

/**
 * Loads `config/.env`, then `config/.env.<TEST_ENV>` (both git-ignored), without overriding variables that are
 * already set: real environment variables (CI, shell) > .env.<TEST_ENV> > .env.
 */
function loadDotenvFiles(): void {
  const read = (file: string) => (fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {});
  const fromShell = new Set(Object.keys(process.env));
  const base = read(path.join(CONFIG_DIR, '.env'));
  const envName = (process.env.TEST_ENV ?? base.TEST_ENV ?? 'dev').trim().toLowerCase();
  const specific = /^[a-z][a-z0-9-]{0,31}$/.test(envName)
    ? read(path.join(CONFIG_DIR, `.env.${envName}`))
    : {};
  for (const [key, value] of Object.entries({ ...base, ...specific })) {
    if (!fromShell.has(key)) process.env[key] = value;
  }
}
loadDotenvFiles();

const optionalUrl = z.url().optional();
const optionalInt = (min: number, max: number) => z.coerce.number().int().min(min).max(max).optional();
const logLevel = z.enum(['error', 'warn', 'info', 'debug']);

/**
 * Every runtime variable the framework reads, validated in one place. Secrets are NOT listed here:
 * they are read by name through the `secrets` fixture (src/base/settings/secrets.ts).
 */
export const RuntimeEnvSchema = z.object({
  TEST_ENV: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9-]{0,31}$/, 'lowercase letters, digits and -')
    .default('dev'),
  /** Limit a run to some apps, e.g. E2E_APPS=health-wealth,surveys. Default: every app in the environment file. */
  E2E_APPS: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        : undefined,
    ),
  KEY_VAULT_URL: optionalUrl,
  PW_SECRETS_DIR: z.string().optional(),
  PW_SECRETS_FILE: z.string().optional(),
  E2E_WORKERS: z
    .string()
    .regex(/^(\d{1,3}|\d{1,3}%)$/, 'a number or a percentage such as 50%')
    .transform((v) => (v.endsWith('%') ? v : Number(v)))
    .optional(),
  E2E_RETRIES: optionalInt(0, 5),
  E2E_MAX_FAILURES: optionalInt(1, 10_000),
  E2E_DATA_SEED: optionalInt(0, Number.MAX_SAFE_INTEGER),
  E2E_SUITE: z.string().optional(),
  E2E_RESULTS_DIR: z.string().optional(),
  E2E_LOG_DIR: z.string().optional(),
  E2E_CONFIRM: z.string().optional(),
  LOG_LEVEL: logLevel.default('info'),
  LOG_FILE_LEVEL: logLevel.default('debug'),
  LOG_CONSOLE_LEVEL: z.union([logLevel, z.literal('off')]).optional(),
  E2E_LOG_RETENTION: z
    .string()
    .regex(/^\d+d?$/)
    .default('30d'),
  CI: z
    .string()
    .optional()
    .transform((v) => !!v && v !== 'false' && v !== '0'),
});

export type RuntimeEnv = z.infer<typeof RuntimeEnvSchema>;

/** Parses the current process environment. Cheap, so it reflects variables set after start-up (for example by the launcher). */
export function runtimeEnv(source: NodeJS.ProcessEnv = process.env): RuntimeEnv {
  const result = RuntimeEnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables (check .env, .env.<env> or your shell):\n${issues}`);
  }
  return result.data;
}

const resultsDir = path.resolve(PROJECT_ROOT, runtimeEnv().E2E_RESULTS_DIR ?? 'results');

/** The repository layout in one place: config/, tests/, results/. */
export const PATHS = {
  root: PROJECT_ROOT,
  config: CONFIG_DIR,
  environments: path.join(CONFIG_DIR, 'environments'),
  qualityGate: path.join(CONFIG_DIR, 'quality-gate.json'),
  branding: path.join(CONFIG_DIR, 'report-branding.cfg'),
  testData: path.join(PROJECT_ROOT, 'tests', 'data'),
  results: resultsDir,
  runs: path.join(resultsDir, 'runs'),
  logs: path.join(resultsDir, 'execution-logs'),
  analysis: path.join(resultsDir, 'analysis'),
  blob: path.join(resultsDir, 'blob'),
  /** Signed-in browser state saved by tests/setup/auth.setup.ts (git-ignored with results/). */
  auth: path.join(resultsDir, '.auth'),
} as const;
