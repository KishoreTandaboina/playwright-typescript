import type { Page, TestInfo } from '@playwright/test';

export interface WebVitals {
  name: string;
  url: string;
  ttfbMs: number;
  domContentLoadedMs: number;
  loadMs: number;
  lcpMs: number | null;
  cls: number;
  transferKb: number;
  requests: number;
}

/**
 * Collects navigation timing, largest contentful paint and cumulative layout shift for the current page
 * (Chromium reports LCP/CLS; other engines report navigation timing only). Attaches the result and
 * records LCP in the perf-lcp-ms annotation for the quality gate.
 */
export async function measureWebVitals(page: Page, testInfo: TestInfo, name: string): Promise<WebVitals> {
  await page.waitForLoadState('load');
  const metrics = await page.evaluate(async () => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const observe = (type: string) =>
      new Promise<PerformanceEntry[]>((resolve) => {
        try {
          const entries: PerformanceEntry[] = [];
          const observer = new PerformanceObserver((list) => entries.push(...list.getEntries()));
          observer.observe({ type, buffered: true });
          setTimeout(() => {
            observer.disconnect();
            resolve(entries);
          }, 250);
        } catch {
          resolve([]);
        }
      });
    const [lcpEntries, shifts] = await Promise.all([
      observe('largest-contentful-paint'),
      observe('layout-shift'),
    ]);
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const last = lcpEntries.at(-1);
    return {
      ttfbMs: nav ? nav.responseStart - nav.startTime : 0,
      domContentLoadedMs: nav ? nav.domContentLoadedEventEnd - nav.startTime : 0,
      loadMs: nav ? nav.loadEventEnd - nav.startTime : 0,
      lcpMs: last ? last.startTime : null,
      cls: shifts.reduce(
        (sum, e) =>
          sum +
          ((e as unknown as { hadRecentInput: boolean; value: number }).hadRecentInput
            ? 0
            : (e as unknown as { value: number }).value),
        0,
      ),
      transferKb:
        (resources.reduce((sum, r) => sum + (r.transferSize || 0), 0) + (nav?.transferSize ?? 0)) / 1024,
      requests: resources.length + 1,
    };
  });
  const round = (n: number) => Math.round(n);
  const vitals: WebVitals = {
    name,
    url: page.url(),
    ttfbMs: round(metrics.ttfbMs),
    domContentLoadedMs: round(metrics.domContentLoadedMs),
    loadMs: round(metrics.loadMs),
    lcpMs: metrics.lcpMs === null ? null : round(metrics.lcpMs),
    cls: Math.round(metrics.cls * 1000) / 1000,
    transferKb: round(metrics.transferKb),
    requests: metrics.requests,
  };
  await testInfo.attach(`web-vitals-${name}.json`, {
    body: JSON.stringify(vitals, null, 2),
    contentType: 'application/json',
  });
  if (vitals.lcpMs !== null)
    testInfo.annotations.push({ type: 'perf-lcp-ms', description: String(vitals.lcpMs) });
  return vitals;
}
