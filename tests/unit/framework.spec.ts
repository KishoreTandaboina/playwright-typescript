import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  enabledAppIds,
  listEnvironments,
  loadEnvConfig,
  parseEnvConfig,
  requiredSecretNames,
  selectedAppIds,
} from '@settings/environment';
import { keyVaultName, Secrets } from '@settings/secrets';
import { safeCell } from '@reporting/excel-report';
import { loadBranding } from '@reporting/word-report';
import { scanText } from '@utils/secret-scanner';
import { sweepSecrets } from '@utils/artifact-sweeper';
import { clearRegisteredSecrets, MASK, registerSecret } from '@utils/redact';
import { runtimeEnv } from '@utils/env';
import { loadTestData, requireKey, testDataEnvironments } from '@utils/test-data-loader';
import { AppDataSchema } from '@models/app.types';
import { ClientDataSchema } from '@models/client.types';

const app = (enabled: boolean, secrets: string[] = []) => ({
  displayName: 'App',
  enabled,
  baseUrl: 'https://app.example.test',
  requiredSecrets: secrets,
});
const minimal = { name: 'qa' };
const withApps = {
  ...minimal,
  requiredSecrets: ['SHARED_TOKEN'],
  apps: {
    'health-wealth': app(true, ['HEALTH_WEALTH_MEMBER_PASSWORD']),
    surveys: app(false, ['SURVEYS_MEMBER_PASSWORD']),
  },
};

/** Runs fn with process.env variables set, restoring them afterwards. */
function withVars<T>(vars: Record<string, string>, fn: () => T): T {
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(before)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test.describe('environment settings', () => {
  test('every committed environment file is valid', () => {
    for (const name of listEnvironments()) expect(() => loadEnvConfig(name), name).not.toThrow();
  });

  test('applies safe defaults', () => {
    const env = parseEnvConfig(minimal);
    expect(env).toMatchObject({
      requireConfirmation: false,
      allowDestructive: false,
      retries: 0,
      requiredSecrets: [],
    });
    expect(env.timeouts.test).toBe(60_000);
  });

  test('rejects unknown keys and bad values', () => {
    expect(() => parseEnvConfig({ ...minimal, baseUrl: 'https://x.test' })).toThrow(/baseUrl|Unrecognized/);
    expect(() => parseEnvConfig({ ...minimal, requiredSecrets: ['lower_case'] })).toThrow(/requiredSecrets/);
    expect(() => parseEnvConfig({ ...minimal, apps: { 'Bad App': app(true) } })).toThrow(/apps\.Bad App/);
    expect(() => parseEnvConfig({ ...minimal, apps: { a1: { ...app(true), baseUrl: 'nope' } } })).toThrow(
      /apps\.a1\.baseUrl/,
    );
    expect(() => parseEnvConfig({ ...minimal, apps: { a1: { ...app(true), baseUrll: 'x' } } })).toThrow(
      /baseUrll|Unrecognized/,
    );
  });

  test('apps are disabled unless enabled, with app defaults', () => {
    const env = parseEnvConfig({
      ...minimal,
      apps: { scoping: { displayName: 'S', baseUrl: 'https://s.test' } },
    });
    expect(env.apps.scoping).toMatchObject({
      enabled: false,
      healthPath: '/',
      testIdAttribute: 'data-testid',
    });
  });

  test('E2E_APPS narrows the apps of a run and rejects unknown ids', () => {
    const env = parseEnvConfig(withApps);
    expect(selectedAppIds(env)).toEqual(['health-wealth', 'surveys']);
    withVars({ E2E_APPS: 'surveys' }, () => {
      expect(selectedAppIds(env)).toEqual(['surveys']);
      expect(enabledAppIds(env)).toEqual([]);
    });
    withVars({ E2E_APPS: 'health-wealth, nope' }, () => {
      expect(() => selectedAppIds(env)).toThrow(/unknown app\(s\): nope/);
    });
  });

  test('a run needs the shared secrets plus those of its enabled apps only', () => {
    expect(requiredSecretNames(parseEnvConfig(withApps))).toEqual([
      'SHARED_TOKEN',
      'HEALTH_WEALTH_MEMBER_PASSWORD',
    ]);
  });
});

test.describe('runtime environment variables', () => {
  test('applies defaults and coerces types', () => {
    const vars = runtimeEnv({ E2E_WORKERS: '4', E2E_RETRIES: '2', CI: 'true' });
    expect(vars).toMatchObject({
      TEST_ENV: 'dev',
      E2E_WORKERS: 4,
      E2E_RETRIES: 2,
      CI: true,
      LOG_LEVEL: 'info',
    });
    expect(runtimeEnv({ E2E_WORKERS: '50%', CI: 'false' })).toMatchObject({ E2E_WORKERS: '50%', CI: false });
    expect(runtimeEnv({ E2E_APPS: ' Surveys, scoping ,' }).E2E_APPS).toEqual(['surveys', 'scoping']);
  });

  test('rejects invalid values with the variable name', () => {
    expect(() => runtimeEnv({ E2E_RETRIES: '9' })).toThrow(/E2E_RETRIES/);
    expect(() => runtimeEnv({ KEY_VAULT_URL: 'not-a-url' })).toThrow(/KEY_VAULT_URL/);
    expect(() => runtimeEnv({ TEST_ENV: 'Bad Env!' })).toThrow(/TEST_ENV/);
  });
});

test.describe('test data', () => {
  test('every environment has valid shared client data and app data that matches its config', () => {
    expect(testDataEnvironments()).toEqual(expect.arrayContaining(listEnvironments()));
    for (const name of listEnvironments()) {
      const env = loadEnvConfig(name);
      const clients = loadTestData('shared/clients', ClientDataSchema, name);
      for (const [id, settings] of Object.entries(env.apps)) {
        const { personas } = loadTestData(id, AppDataSchema.loose(), name);
        const where = `${name}/${id}.json`;
        const list = Object.values(personas);
        // A persona's password secret must be required by its app, so preflight reports it when missing.
        expect(settings.requiredSecrets, where).toEqual(
          expect.arrayContaining(list.map((p) => p.passwordSecret)),
        );
        // Personas link to the shared client data by id.
        const clientIds = list.flatMap((p) => (p.clientId ? [p.clientId] : []));
        const memberNumbers = list.flatMap((p) => (p.memberNumber ? [p.memberNumber] : []));
        expect(
          clients.clients.map((c) => c.id),
          where,
        ).toEqual(expect.arrayContaining(clientIds));
        expect(
          clients.members.map((m) => m.memberNumber),
          where,
        ).toEqual(expect.arrayContaining(memberNumbers));
      }
    }
  });

  test('shared client data rejects members of unknown clients or schemes', () => {
    const data = {
      clients: [{ id: 'c1', name: 'C1', schemes: [{ id: 's1', name: 'S1', type: 'health' }] }],
      members: [{ memberNumber: 'M1', clientId: 'c1', firstName: 'A', lastName: 'B', schemes: ['s1'] }],
    };
    expect(ClientDataSchema.safeParse(data).success).toBe(true);
    const bad = ClientDataSchema.safeParse({
      ...data,
      members: [
        { memberNumber: 'M2', clientId: 'c2', firstName: 'A', lastName: 'B', schemes: [] },
        { ...data.members[0], schemes: ['s9'] },
      ],
    });
    expect(bad.error?.issues.map((i) => i.message)).toEqual([
      "unknown client 'c2'",
      "scheme 's9' is not a scheme of client 'c1'",
    ]);
  });

  test('requireKey names the missing key', () => {
    expect(requireKey({ a: 1 }, 'a')).toBe(1);
    expect(() => requireKey({ a: 1 }, 'b', 'product')).toThrow(/Unknown product 'b'. Available: a/);
  });
});

test.describe('secrets', () => {
  test('reads the private file, ignores placeholders and reports names only', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-secrets-'));
    const file = path.join(dir, 'unit.qa.secrets.env');
    fs.writeFileSync(file, 'UNIT_PASSWORD=from-file-value\nUNIT_TOKEN=REPLACE_ME\n');
    process.env.PW_SECRETS_FILE = file;
    try {
      const env = parseEnvConfig({ ...minimal, requiredSecrets: ['UNIT_PASSWORD', 'UNIT_TOKEN'] });
      const secrets = new Secrets(env);
      expect(secrets.get('UNIT_PASSWORD')).toBe('from-file-value');
      expect(secrets.missing()).toEqual(['UNIT_TOKEN']);
      expect(() => secrets.get('UNIT_TOKEN')).toThrow(/UNIT_TOKEN.*not set/);
      expect(JSON.stringify(secrets.source)).not.toContain('from-file-value');
    } finally {
      delete process.env.PW_SECRETS_FILE;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('maps names to Key Vault secret names', () => {
    expect(keyVaultName('HEALTH_WEALTH_MEMBER_PASSWORD')).toBe('health-wealth-member-password');
  });

  test('artifact sweep masks registered values in text artifacts only', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sweep-'));
    try {
      registerSecret('sweep-value-123');
      fs.writeFileSync(path.join(dir, 'result.json'), '{"name":"Fill \\"sweep-value-123\\""}');
      fs.writeFileSync(path.join(dir, 'clean.json'), '{"name":"ok"}');
      fs.writeFileSync(path.join(dir, 'shot.png'), 'sweep-value-123');
      expect(sweepSecrets(dir).map((f) => path.basename(f))).toEqual(['result.json']);
      expect(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')).toBe(`{"name":"Fill \\"${MASK}\\""}`);
    } finally {
      clearRegisteredSecrets();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

test.describe('report safety', () => {
  test('Excel cells that look like formulas are written as text', () => {
    expect(safeCell('=HYPERLINK("http://x")')).toBe(`'=HYPERLINK("http://x")`);
    expect(safeCell('@SUM(1)')).toBe(`'@SUM(1)`);
    expect(safeCell('+cmd|calc!A1')).toBe(`'+cmd|calc!A1`);
    expect(safeCell('@smoke')).toBe('@smoke');
    expect(safeCell('-')).toBe('-');
    expect(safeCell('normal')).toBe('normal');
    expect(safeCell(5)).toBe(5);
  });

  test('branding file rejects unknown keys', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brand-')), 'report-branding.cfg');
    fs.writeFileSync(file, '# comment\nCLIENT=Contoso\n');
    expect(loadBranding(file).CLIENT).toBe('Contoso');
    fs.writeFileSync(file, 'CLEINT=Contoso\n');
    expect(() => loadBranding(file)).toThrow(/unknown setting 'CLEINT'/);
  });
});

test.describe('secret scanner', () => {
  test('finds literal secrets, names the rule, never the value', () => {
    const findings = scanText(
      'x.ts',
      [
        `const password = 'Hunter2!x';`, // secret-scan: ignore
        `"passwordSecret": "Hunter2!x_PASSWORD",`, // secret-scan: ignore
        `await page.getByTestId('password').fill('Hunter2!x');`, // secret-scan: ignore
        `headers: { Authorization: 'Bearer abcdefghijklmnopqrstuvwxyz123' }`, // secret-scan: ignore
      ].join('\n'),
    );
    expect(findings.map((f) => f.line)).toEqual(expect.arrayContaining([1, 2, 3, 4]));
    expect(JSON.stringify(findings)).not.toContain('Hunter2');
  });

  test('allows references to secrets and reviewed lines', () => {
    const clean = [
      `const password = secrets.get('HEALTH_WEALTH_MEMBER_PASSWORD');`,
      `password: process.env.APP_PASSWORD,`,
      `"passwordSecret": "HEALTH_WEALTH_MEMBER_PASSWORD",`,
      `APP_PASSWORD=REPLACE_ME`,
      `const token = 'not-really-a-token'; // secret-scan: ignore`,
    ].join('\n');
    expect(scanText('y.ts', clean)).toEqual([]);
  });
});
