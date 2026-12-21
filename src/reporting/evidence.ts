import path from 'node:path';

/** Repository-relative paths of the evidence Playwright kept for a failed test (screenshot, video, trace, page snapshot). */
export interface FailureEvidence {
  screenshot?: string;
  video?: string;
  trace?: string;
  errorContext?: string;
}

/**
 * Picks the evidence files from a test result's attachments. Playwright names them `screenshot`, `video`, `trace` and
 * `error-context`; attachments without a file (inline bodies such as test-log.txt) are ignored. The last screenshot
 * is used, which is the one taken at the moment of failure.
 */
export function failureEvidence(
  attachments: ReadonlyArray<{ name: string; path?: string }>,
  root: string,
): FailureEvidence {
  const evidence: FailureEvidence = {};
  const rel = (p: string) => path.relative(root, p).replace(/\\/g, '/');
  for (const a of attachments) {
    if (!a.path) continue;
    if (a.name === 'screenshot') evidence.screenshot = rel(a.path);
    else if (a.name === 'video') evidence.video = rel(a.path);
    else if (a.name === 'trace') evidence.trace = rel(a.path);
    else if (a.name === 'error-context') evidence.errorContext = rel(a.path);
  }
  return evidence;
}

/** One line for logs and spreadsheets, e.g. "screenshot: results/…/test-failed-1.png; trace: …". */
export function evidenceText(evidence: FailureEvidence | undefined): string {
  if (!evidence) return '';
  return (['screenshot', 'trace', 'video', 'errorContext'] as const)
    .filter((k) => evidence[k])
    .map((k) => `${k === 'errorContext' ? 'error context' : k}: ${evidence[k]}`)
    .join('; ');
}
