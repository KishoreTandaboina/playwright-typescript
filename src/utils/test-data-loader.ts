import fs from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';
import { currentEnvName } from '@settings/environment';
import { PATHS } from '@utils/env';

export const TEST_DATA_DIR = PATHS.testData;

/**
 * Loads static test data for the current environment from tests/data/<TEST_ENV>/<name>.json and validates it.
 * Callable at module level, so specs can generate data-driven tests from it.
 */
export function loadTestData<S extends z.ZodType>(
  name: string,
  schema: S,
  envName = currentEnvName(),
): z.infer<S> {
  // '<app>' or 'shared/<name>' (data common to every app).
  if (!/^(shared\/)?[a-z0-9][a-z0-9_-]*$/i.test(name)) throw new Error(`Invalid test data name '${name}'.`);
  const file = path.join(TEST_DATA_DIR, envName, `${name}.json`);
  const rel = path.relative(PATHS.root, file);
  if (!fs.existsSync(file)) throw new Error(`No test data ${rel} for environment '${envName}'.`);
  const result = schema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid test data ${rel}:\n${issues}`);
  }
  return result.data;
}

export function testDataEnvironments(): string[] {
  if (!fs.existsSync(TEST_DATA_DIR)) return [];
  return fs.readdirSync(TEST_DATA_DIR).filter((d) => fs.statSync(path.join(TEST_DATA_DIR, d)).isDirectory());
}

/** Returns record[key], or fails with a clear message naming the missing key (instead of a later undefined error). */
export function requireKey<T>(record: Record<string, T>, key: string, what = 'test data entry'): T {
  const value = record[key];
  if (value === undefined)
    throw new Error(`Unknown ${what} '${key}'. Available: ${Object.keys(record).join(', ')}`);
  return value;
}
