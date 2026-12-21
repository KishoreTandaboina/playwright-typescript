---
name: e2e-secrets
description: Make tests secret-safe and set up the private secrets file for an environment
disable-model-invocation: true
---

# Set up secrets for an environment

Make sure every password, token, API key and connection string is read from a private file outside the
repository, environment variables, or Azure Key Vault, as described in README "Secrets". Secret values
never pass through chat, code, test data or the repository.

## Inputs

- **Environment**: `dev`, `qa`, `staging`, `prod`... Default: `dev`.
- **Scope**: files or folders to secure. Default: `src/` and `tests/`.

## Steps

1. **Scan.** Run `npm run scan:secrets`. Its `Possible secret exposure` lines name the file, line and rule,
   never the value. Then read the scoped code for what the scan cannot see: secrets built from parts,
   secrets in test titles or `log.*` calls, `fill()` used for password fields, tokens printed from responses.
2. **Fix.** Replace each literal with `secrets.get('<NAME>')` (UPPER_SNAKE_CASE, app-prefixed, for example
   `CRM_API_KEY`). Enter secrets in the UI with `fillSecret()`. Remove secrets from titles, logs and annotations.
   Add each NAME to `apps.<app>.requiredSecrets` (or the shared `requiredSecrets`) in `config/environments/<env>.json`. Never write the removed values anywhere.
3. **Create the private file.** On Windows:
   `powershell -ExecutionPolicy Bypass -File .\scripts\New-SecretsFile.ps1 -Environment <env> -Names NAME1,NAME2`.
   On Linux/macOS: `./scripts/new-secrets-file.sh <env> NAME1 NAME2`. Both create
   `~/.pw-secrets/e2e.<env>.secrets.env` with `NAME=REPLACE_ME` lines and owner-only access, and never overwrite.
   Do not open, read or edit the created file.
4. **Verify.** `npm run preflight -- <env>` must show `Required secrets OK` once the user has filled the file
   (before that, it lists the missing NAMES), and `npm run scan:secrets` must report no findings.
5. **Hand over.** List the code changes, the secret NAMES the user must fill in, and these steps:
   1. Open `~/.pw-secrets/e2e.<env>.secrets.env` and replace each `REPLACE_ME`.
   2. For CI, add the same NAMES as GitHub Actions secrets / Azure DevOps secret variables, or as Key Vault
      secrets named in kebab-case (`CRM_API_KEY` → `crm-api-key`) with `keyVaultUrl` set for the environment.
   3. Rotate any secret that was in the code before: it may be in version control or old reports.

## Rules

- Never ask for, display, store or repeat secret values. If the user pastes one, do not repeat it and advise rotating it.
- Never open secrets files. Create them only with the scripts above.
- Do not run tests against staging or prod.
