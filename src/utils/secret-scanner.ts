import fs from 'node:fs';
import path from 'node:path';

export interface Finding {
  file: string;
  line: number;
  rule: string;
}

/** Add this marker on a line (or "secret-scan: ignore-next-line" on the line before) to accept a reviewed false positive. */
export const IGNORE_MARKER = 'secret-scan: ignore';
const IGNORE_NEXT = 'secret-scan: ignore-next-line';

const RULES: Array<{ rule: string; pattern: RegExp }> = [
  {
    // Values that are secret NAMES ("passwordSecret": "APP_MEMBER_PASSWORD") are references, not secrets.
    rule: 'literal password/secret/token assignment',
    pattern:
      /\b[\w.-]*(?:password|passwd|pwd|secret|token|api[_-]?key|client[_-]?secret)[\w.-]*["']?\s*[:=]\s*["'`](?!\s*["'`])(?!REPLACE_ME)(?!\$\{)(?!process\.env)(?![A-Z][A-Z0-9_]*_(?:PASSWORD|SECRET|TOKEN|KEY)["'`])[^"'`\s]{4,}["'`]/i,
  },
  {
    rule: 'literal value typed into a password field',
    pattern: /password["'`]?\)?\s*\)?\s*\.(?:fill|type|pressSequentially)\(\s*["'`][^"'`$]{4,}["'`]/i,
  },
  { rule: 'bearer token', pattern: /\bbearer\s+[A-Za-z0-9\-._~+/]{20,}=*/i },
  { rule: 'JSON web token', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { rule: 'AWS access key', pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { rule: 'private key block', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { rule: 'Azure storage / service bus key', pattern: /\b(AccountKey|SharedAccessKey)=[A-Za-z0-9+/=]{20,}/ },
  { rule: 'credentials in URL', pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@'"`]+:[^@\s/'"`$]{3,}@/i },
  { rule: 'GitHub token', pattern: /\b(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/ },
];

export function scanText(file: string, content: string): Finding[] {
  const findings: Finding[] = [];
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (line.includes(IGNORE_MARKER) || (index > 0 && lines[index - 1]?.includes(IGNORE_NEXT))) return;
    for (const { rule, pattern } of RULES) {
      if (pattern.test(line)) findings.push({ file, line: index + 1, rule });
    }
  });
  return findings;
}

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'reports',
  'results',
  'test-results',
  'playwright-report',
  'blob-report',
  '.auth',
]);
const EXTENSIONS = new Set([
  '.ts',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.yml',
  '.yaml',
  '.env',
  '.md',
  '.ps1',
  '.sh',
  '.bat',
  '.csv',
  '.txt',
  '.cfg',
]);

export function scanTree(root: string, targets: string[]): Finding[] {
  const findings: Finding[] = [];
  const visit = (p: string) => {
    if (!fs.existsSync(p)) return;
    const stat = fs.statSync(p);
    if (stat.isDirectory()) {
      if (SKIP_DIRS.has(path.basename(p))) return;
      for (const entry of fs.readdirSync(p)) visit(path.join(p, entry));
    } else if (
      EXTENSIONS.has(path.extname(p).toLowerCase()) &&
      // Dependency manifests list package names such as @azure/keyvault-secrets, not secret values.
      !['package.json', 'package-lock.json'].includes(path.basename(p)) &&
      stat.size < 2_000_000
    ) {
      findings.push(...scanText(path.relative(root, p).replace(/\\/g, '/'), fs.readFileSync(p, 'utf8')));
    }
  };
  for (const t of targets) visit(path.resolve(root, t));
  return findings;
}
