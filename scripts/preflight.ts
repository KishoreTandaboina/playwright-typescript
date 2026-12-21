/**
 * Environment check before running tests: machine, dependencies, browsers, settings, secrets (names only),
 * reachability, repository hygiene. Exit code 1 when any check FAILs.
 *
 *   npm run preflight                 (TEST_ENV or dev)
 *   npm run preflight -- qa --offline (skip network checks)
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import {
  PROJECT_ROOT,
  appSettings,
  enabledAppIds,
  listEnvironments,
  loadEnvConfig,
  requiredSecretNames,
  selectedAppIds,
  type EnvConfig,
} from '@settings/environment';
import { getSecrets } from '@settings/secrets';
import { loadGateConfig } from '@reporting/quality-gate';
import { loadBranding } from '@reporting/word-report';
import { PATHS } from '@utils/env';
import { scanTree } from '@utils/secret-scanner';

type Status = 'OK' | 'WARN' | 'FAIL';
const rows: Array<[Status, string, string]> = [];
const check = (status: Status, name: string, detail: string) => rows.push([status, name, detail]);

async function reachable(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const started = Date.now();
    const response = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller.signal });
    return `HTTP ${response.status} in ${Date.now() - started} ms`;
  } finally {
    clearTimeout(timer);
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const offline = args.includes('--offline');
  const envArg = args.find((a) => !a.startsWith('-'));
  if (envArg) process.env.TEST_ENV = envArg;

  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
  check(
    major > 20 || (major === 20 && minor >= 18) ? 'OK' : 'FAIL',
    'Node.js',
    `${process.version} (needs 20.18+)`,
  );

  try {
    const pw = (await import('@playwright/test/package.json')) as { version: string };
    check('OK', 'Playwright', pw.version);
  } catch {
    check('FAIL', 'Playwright', 'not installed: run npm ci');
  }

  const browserPath = chromium.executablePath();
  check(
    fs.existsSync(browserPath) ? 'OK' : 'FAIL',
    'Chromium browser',
    fs.existsSync(browserPath) ? browserPath : 'missing: run npx playwright install --with-deps',
  );

  let env: EnvConfig | undefined;
  try {
    env = loadEnvConfig();
    check('OK', 'Environment', `${env.name} (available: ${listEnvironments().join(', ')})`);
    for (const id of selectedAppIds(env)) {
      const a = appSettings(env, id);
      check(
        a.enabled ? 'OK' : 'WARN',
        `App ${id}`,
        a.enabled
          ? `${a.baseUrl}${a.apiBaseUrl ? ` | ${a.apiBaseUrl}` : ''}`
          : `disabled in config/environments/${env.name}.json: its tests are skipped`,
      );
    }
    check(
      'OK',
      'Safety',
      `confirmation ${env.requireConfirmation ? 'required' : 'not required'}, destructive tests ${env.allowDestructive ? 'allowed' : 'skipped'}`,
    );
  } catch (error) {
    check('FAIL', 'Environment', (error as Error).message);
  }

  if (env) {
    try {
      const secrets = getSecrets(env);
      const missing = secrets.missing();
      check(
        secrets.source.fileExists ? 'OK' : 'WARN',
        'Secrets file',
        `${secrets.source.file}${secrets.source.fileExists ? '' : ' (not found; create it with scripts/New-SecretsFile.ps1 or scripts/new-secrets-file.sh)'}`,
      );
      for (const warning of secrets.source.warnings) check('WARN', 'Secrets file', warning);
      check(
        missing.length ? 'FAIL' : 'OK',
        'Required secrets',
        missing.length
          ? `missing: ${missing.join(', ')}`
          : `${requiredSecretNames(env).length} present (${requiredSecretNames(env).join(', ') || 'none'})`,
      );
      check(
        'OK',
        'Key Vault',
        env.keyVaultUrl
          ? `${env.keyVaultUrl} (read in global setup with DefaultAzureCredential)`
          : 'not configured',
      );
    } catch (error) {
      check('FAIL', 'Secrets', (error as Error).message);
    }
    if (!offline) {
      const targets = enabledAppIds(env).flatMap((id) => {
        const a = appSettings(env, id);
        return [
          [`${id} web reachable`, new URL(a.healthPath, a.baseUrl).toString()],
          ...(a.apiBaseUrl ? [[`${id} API reachable`, a.apiBaseUrl]] : []),
        ] as Array<[string, string]>;
      });
      for (const [name, url] of targets) {
        try {
          check('OK', name, `${url}: ${await reachable(url)}`);
        } catch (error) {
          check('FAIL', name, `${url}: ${(error as Error).message} (check VPN / proxy / URL)`);
        }
      }
    }
  }

  try {
    const gate = loadGateConfig(PATHS.qualityGate);
    check(
      'OK',
      'Quality gate',
      `${gate.common.length} common rule(s), environments: ${Object.keys(gate.environments).join(', ') || 'none'}`,
    );
  } catch (error) {
    check('FAIL', 'Quality gate', (error as Error).message);
  }

  try {
    const branding = loadBranding(PATHS.branding);
    const logoOk = !branding.LOGO || fs.existsSync(path.resolve(PROJECT_ROOT, branding.LOGO));
    check(
      logoOk ? 'OK' : 'WARN',
      'Report branding',
      `${branding.CLIENT || '(no client)'} / ${branding.PROJECT || '(no project)'}${logoOk ? '' : `; logo not found: ${branding.LOGO}`}`,
    );
  } catch (error) {
    check('FAIL', 'Report branding', (error as Error).message);
  }

  const gitignore = fs.existsSync(path.join(PROJECT_ROOT, '.gitignore'))
    ? fs.readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8')
    : '';
  const needed = ['.env', '.env.*', '*.secrets.env', 'results/'];
  const notIgnored = needed.filter((p) => !gitignore.includes(p));
  check(
    notIgnored.length ? 'FAIL' : 'OK',
    '.gitignore',
    notIgnored.length
      ? `does not exclude: ${notIgnored.join(', ')}`
      : 'excludes secrets, auth state and reports',
  );

  const findings = scanTree(PROJECT_ROOT, ['src', 'tests', 'config', 'scripts']);
  check(
    findings.length ? 'FAIL' : 'OK',
    'Secret scan',
    findings.length
      ? `${findings.length} possible secret(s): ${findings
          .slice(0, 5)
          .map((f) => `${f.file}:${f.line} ${f.rule}`)
          .join('; ')}`
      : 'no literal secrets found',
  );

  const width = Math.max(...rows.map((r) => r[1].length));
  for (const [status, name, detail] of rows)
    console.log(`${status.padEnd(4)}  ${name.padEnd(width)}  ${detail}`);
  const failed = rows.filter((r) => r[0] === 'FAIL').length;
  console.log(failed ? `\nPreflight FAILED: ${failed} check(s).` : '\nPreflight OK.');
  return failed ? 1 : 0;
}

void main().then((code) => process.exit(code));
