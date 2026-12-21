/**
 * Scans the repository for literal secrets (passwords, tokens, keys, credentials in URLs). Reports the file,
 * line and rule, never the value. Exit code 1 on findings. Mark a reviewed false positive with "secret-scan: ignore".
 */
import { PROJECT_ROOT } from '@settings/environment';
import { scanTree } from '@utils/secret-scanner';

const targets = process.argv.slice(2);
const findings = scanTree(PROJECT_ROOT, targets.length ? targets : ['.']);
const unique = [...new Map(findings.map((f) => [`${f.file}:${f.line}:${f.rule}`, f])).values()];
for (const f of unique) console.log(`Possible secret exposure: ${f.file}:${f.line} (${f.rule})`);
console.log(
  unique.length
    ? `\n${unique.length} finding(s). Move the values to the secrets file and read them with secrets.get('NAME').`
    : 'Secret scan: no literal secrets found.',
);
process.exit(unique.length ? 1 : 0);
