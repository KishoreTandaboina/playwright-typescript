import type { FailureEvidence } from './evidence';

export type Outcome = 'passed' | 'failed' | 'flaky' | 'skipped';

export interface TestRecord {
  id: string;
  project: string;
  /** Application the test belongs to (tests/apps/<app>), 'cross-app', or '' for framework tests. */
  app?: string;
  file: string;
  line: number;
  suite: string;
  title: string;
  tags: string[];
  outcome: Outcome;
  /** When the final attempt started (ISO). Missing in summaries written before this field existed. */
  startedAt?: string;
  /** Duration of the final attempt, in ms. */
  durationMs: number;
  retries: number;
  error?: string;
  /** Blocking accessibility violations reported through the a11y-violations annotation. */
  a11yViolations?: number;
  /** Largest contentful paint reported through the perf-lcp-ms annotation. */
  lcpMs?: number;
  annotations: Array<{ type: string; description?: string }>;
  attachments: string[];
  /** Screenshot, trace, video and page snapshot kept for a failed or flaky test (repository-relative paths). */
  evidence?: FailureEvidence;
}

export interface GateResult {
  name: string;
  metric: string;
  filter: string;
  threshold: string;
  actual: number | null;
  status: 'PASS' | 'FAIL' | 'N/A';
}

export interface AppRunInfo {
  id: string;
  displayName: string;
  enabled: boolean;
  baseUrl: string;
  apiBaseUrl?: string;
}

export interface RunSummary {
  runId: string;
  environment: string;
  /** The client's applications in this environment that the run covered. */
  apps: AppRunInfo[];
  suite?: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  playwrightStatus: string;
  outcome: 'PASSED' | 'FAILED';
  failureReasons: string[];
  totals: { total: number; passed: number; failed: number; flaky: number; skipped: number; passRate: number };
  projects: string[];
  workers: number;
  shard?: string;
  git: { commit?: string; branch?: string };
  host: { os: string; node: string; playwright: string; ci: boolean };
  gate: { file: string; status: 'PASSED' | 'FAILED' | 'SKIPPED'; results: GateResult[] };
  globalErrors: string[];
  tests: TestRecord[];
  artifacts: Record<string, string>;
}
