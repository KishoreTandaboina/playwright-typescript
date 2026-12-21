import path from 'node:path';
import eslint from '@eslint/js';
import playwright from 'eslint-plugin-playwright';
import tseslint from 'typescript-eslint';

const ROOT = path.resolve(import.meta.dirname, '..');

export default tseslint.config(
  // Lives in config/; patterns below are relative to the repository root (basePath).
  { basePath: ROOT },
  { ignores: ['node_modules/', 'results/'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['config/eslint.config.mjs'] },
        tsconfigRootDir: ROOT,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-require-imports': 'off',
      'no-empty-pattern': 'off',
    },
  },
  {
    files: ['tests/**/*.ts'],
    ...playwright.configs['flat/recommended'],
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/missing-playwright-await': 'error',
      'playwright/no-conditional-in-test': 'off',
      'playwright/expect-expect': ['warn', { assertFunctionPatterns: ['^expect', 'storageState$'] }],
      'playwright/no-skipped-test': ['error', { allowConditional: true }],
      'playwright/no-focused-test': 'error',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-force-option': 'error',
      'playwright/no-networkidle': 'error',
      'playwright/no-page-pause': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              importNames: ['test', 'expect'],
              message:
                "Import test/expect from '@apps/<app>/fixture' (or '@fixtures' for cross-app tests) to get the framework fixtures.",
            },
          ],
          patterns: [
            {
              group: ['**/src/**', '../*'],
              message: 'Use path aliases (@apps/*, @fixtures, @pages/*, @api/*, @utils/*, ...).',
            },
          ],
        },
      ],
    },
  },
  {
    // Framework unit tests and the health check run without the app fixtures on purpose.
    files: ['tests/unit/**/*.ts', 'tests/setup/health.setup.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/src/**', '../*'], message: 'Use path aliases.' }] },
      ],
    },
  },
  {
    // Page objects and components expose locators and actions; assertions belong in the specs.
    files: ['src/base/pages/**/*.ts', 'src/apps/*/pages/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              importNames: ['expect'],
              message: 'Keep assertions in .spec.ts files, not in page objects.',
            },
            { name: '@fixtures', message: 'Page objects must not depend on test fixtures.' },
          ],
          patterns: [
            {
              group: ['@apps/*/fixture', '**/fixture'],
              message: 'Page objects must not depend on test fixtures.',
            },
          ],
        },
      ],
    },
  },
  { files: ['**/*.mjs'], ...tseslint.configs.disableTypeChecked },
);
