import fs from 'node:fs';
import path from 'node:path';
import { hasRegisteredSecrets, redactRegistered } from '@utils/redact';

const TEXT_EXTENSIONS = new Set(['.json', '.xml', '.txt', '.md', '.log', '.jsonl', '.csv', '.properties']);

/**
 * Defense in depth: after a run, masks registered secret values in the run's text artifacts
 * (JSON/JUnit results, Allure results, text attachments). Returns the files that were changed.
 * Binary artifacts (traces, screenshots, videos) cannot be rewritten; see README "How secrets are protected".
 */
export function sweepSecrets(dir: string): string[] {
  if (!hasRegisteredSecrets() || !fs.existsSync(dir)) return [];
  const changed: string[] = [];
  const visit = (p: string) => {
    const stat = fs.statSync(p);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(p)) visit(path.join(p, entry));
      return;
    }
    if (!TEXT_EXTENSIONS.has(path.extname(p).toLowerCase()) || stat.size > 50_000_000) return;
    const original = fs.readFileSync(p, 'utf8');
    const cleaned = redactRegistered(original);
    if (cleaned !== original) {
      fs.writeFileSync(p, cleaned);
      changed.push(p);
    }
  };
  visit(dir);
  return changed;
}
