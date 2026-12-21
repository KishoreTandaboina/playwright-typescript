import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import type { EnvConfig } from '@settings/environment';

export interface A11yScanOptions {
  /** Restrict the scan to a CSS selector. */
  include?: string;
  exclude?: string[];
  /** Rule ids accepted for this scan in addition to the environment's knownIssues. */
  allow?: string[];
}

export interface A11yScanResult {
  name: string;
  url: string;
  total: number;
  blocking: Array<{ id: string; impact: string; help: string; nodes: number; helpUrl: string }>;
  nonBlocking: Array<{ id: string; impact: string; nodes: number }>;
}

/**
 * Runs an axe-core scan with the environment's WCAG tags, attaches the full result to the test,
 * and records blocking violations in the a11y-violations annotation for the quality gate.
 */
export async function scanAccessibility(
  page: Page,
  testInfo: TestInfo,
  env: EnvConfig,
  name: string,
  options: A11yScanOptions = {},
): Promise<A11yScanResult> {
  let builder = new AxeBuilder({ page }).withTags(env.a11y.tags);
  if (options.include) builder = builder.include(options.include);
  for (const selector of options.exclude ?? []) builder = builder.exclude(selector);
  const results = await builder.analyze();
  const accepted = new Set([...env.a11y.knownIssues, ...(options.allow ?? [])]);
  const failOn = new Set<string>(env.a11y.failOnImpact);
  const blocking = results.violations
    .filter((v) => failOn.has(v.impact ?? '') && !accepted.has(v.id))
    .map((v) => ({
      id: v.id,
      impact: v.impact ?? 'unknown',
      help: v.help,
      nodes: v.nodes.length,
      helpUrl: v.helpUrl,
    }));
  const nonBlocking = results.violations
    .filter((v) => !blocking.some((b) => b.id === v.id))
    .map((v) => ({ id: v.id, impact: v.impact ?? 'unknown', nodes: v.nodes.length }));
  const summary: A11yScanResult = {
    name,
    url: page.url(),
    total: results.violations.length,
    blocking,
    nonBlocking,
  };
  await testInfo.attach(`a11y-${name}.json`, {
    body: JSON.stringify({ summary, violations: results.violations }, null, 2),
    contentType: 'application/json',
  });
  testInfo.annotations.push({ type: 'a11y-violations', description: String(blocking.length) });
  return summary;
}
