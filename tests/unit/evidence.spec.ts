import path from 'node:path';
import { expect, test } from '@playwright/test';
import { evidenceText, failureEvidence } from '@reporting/evidence';

test.describe('failure evidence', () => {
  test('keeps file attachments as repository-relative paths and the last screenshot', () => {
    const root = path.resolve('/repo');
    const run = path.join(root, 'results', 'runs', 'r1', 'test-results', 't');
    const evidence = failureEvidence(
      [
        { name: 'screenshot', path: path.join(run, 'test-failed-1.png') },
        { name: 'screenshot', path: path.join(run, 'test-failed-2.png') },
        { name: 'trace', path: path.join(run, 'trace.zip') },
        { name: 'test-log.txt' },
      ],
      root,
    );
    expect(evidence).toEqual({
      screenshot: 'results/runs/r1/test-results/t/test-failed-2.png',
      trace: 'results/runs/r1/test-results/t/trace.zip',
    });
    expect(evidenceText(evidence)).toBe(
      'screenshot: results/runs/r1/test-results/t/test-failed-2.png; trace: results/runs/r1/test-results/t/trace.zip',
    );
    expect(evidenceText(undefined)).toBe('');
  });
});
