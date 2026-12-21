import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PATHS } from '@utils/env';
import { redact } from '@utils/redact';
import { appsText } from './excel-report';
import type { RunSummary, TestRecord } from './types';

export interface Branding {
  TITLE: string;
  CLIENT: string;
  PROJECT: string;
  PREPARED_BY: string;
  AUTHOR: string;
  LOGO: string;
  CLASSIFICATION: string;
}

const BRANDING_KEYS = [
  'TITLE',
  'CLIENT',
  'PROJECT',
  'PREPARED_BY',
  'AUTHOR',
  'LOGO',
  'CLASSIFICATION',
] as const;

/** Reads KEY=value branding. The file is data: unknown keys are rejected. */
export function loadBranding(file: string): Branding {
  const branding: Branding = {
    TITLE: 'End-to-End Functional Test Report',
    CLIENT: '',
    PROJECT: '',
    PREPARED_BY: '',
    AUTHOR: '',
    LOGO: '',
    CLASSIFICATION: '',
  };
  if (!fs.existsSync(file)) return branding;
  fs.readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;
      const eq = line.indexOf('=');
      const key = line.slice(0, eq).trim();
      if (eq < 1 || !(BRANDING_KEYS as readonly string[]).includes(key)) {
        throw new Error(`${file}:${i + 1}: unknown setting '${key}'. Allowed: ${BRANDING_KEYS.join(', ')}.`);
      }
      branding[key as keyof Branding] = line.slice(eq + 1).trim();
    });
  return branding;
}

const COLORS = { primary: '1F4E79', pass: 'C6EFCE', fail: 'FFC7CE', warn: 'FFEB9C', grey: 'EDEDED' };
const STATUS_FILL: Record<string, string> = {
  PASS: COLORS.pass,
  PASSED: COLORS.pass,
  passed: COLORS.pass,
  FAIL: COLORS.fail,
  FAILED: COLORS.fail,
  failed: COLORS.fail,
  flaky: COLORS.warn,
  'N/A': COLORS.grey,
  skipped: COLORS.grey,
};

type CellValue = string | number | boolean | null | undefined;

const text = (value: CellValue, bold = false) =>
  new TextRun({ text: redact(String(value ?? '')), bold, size: 18 });

function cell(value: CellValue, opts: { header?: boolean; fill?: string; width?: number } = {}): TableCell {
  const fill = opts.header ? COLORS.primary : opts.fill;
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    shading: fill ? { type: ShadingType.CLEAR, color: 'auto', fill } : undefined,
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text: redact(String(value ?? '')),
            bold: opts.header,
            color: opts.header ? 'FFFFFF' : undefined,
            size: 18,
          }),
        ],
      }),
    ],
  });
}

function table(headers: string[], rows: CellValue[][], widths: number[], statusColumn?: number): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((h, i) => cell(h, { header: true, width: widths[i] })),
      }),
      ...rows.map(
        (row) =>
          new TableRow({
            children: row.map((v, i) =>
              cell(v, { width: widths[i], fill: i === statusColumn ? STATUS_FILL[String(v)] : undefined }),
            ),
          }),
      ),
    ],
  });
}

const h1 = (t: string) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 300, after: 120 },
    children: [new TextRun(t)],
  });
const para = (t: string) => new Paragraph({ spacing: { after: 120 }, children: [text(t)] });
const bullet = (t: string) => new Paragraph({ bullet: { level: 0 }, children: [text(t)] });

function pngSize(data: Buffer): { width: number; height: number } | undefined {
  if (data.length > 24 && data.toString('ascii', 1, 4) === 'PNG')
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  return undefined;
}

function logo(branding: Branding, root: string): Paragraph[] {
  if (!branding.LOGO) return [];
  const file = path.resolve(root, branding.LOGO);
  const ext = path.extname(file).slice(1).toLowerCase();
  const type = ({ png: 'png', jpg: 'jpg', jpeg: 'jpg', gif: 'gif', bmp: 'bmp' } as const)[ext as 'png'];
  if (!type || !fs.existsSync(file)) return [];
  const data = fs.readFileSync(file);
  const size = pngSize(data) ?? { width: 400, height: 160 };
  const width = Math.min(240, size.width);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [
        new ImageRun({
          type,
          data,
          transformation: { width, height: Math.round((size.height / size.width) * width) },
        }),
      ],
    }),
  ];
}

const MAX_SCREENSHOTS = 15;

/** Embeds the failure screenshots (up to MAX_SCREENSHOTS), scaled to the page width, each with a caption. */
function failureScreenshots(failed: TestRecord[], root: string): Paragraph[] {
  const shots = failed.filter(
    (t) => t.evidence?.screenshot && fs.existsSync(path.resolve(root, t.evidence.screenshot)),
  );
  const out: Paragraph[] = [];
  shots.slice(0, MAX_SCREENSHOTS).forEach((t, i) => {
    const data = fs.readFileSync(path.resolve(root, t.evidence?.screenshot as string));
    const size = pngSize(data) ?? { width: 1280, height: 720 };
    // Fit within the page (600 x 820 px): full-page screenshots can be very tall.
    const scale = Math.min(1, 600 / size.width, 820 / size.height);
    const transformation = { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
    out.push(
      new Paragraph({
        spacing: { before: 240 },
        children: [new ImageRun({ type: 'png', data, transformation })],
      }),
      new Paragraph({
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: redact(`Figure ${i + 1}: ${t.project} – ${testName(t)} (${t.evidence?.screenshot})`),
            italics: true,
            size: 16,
          }),
        ],
      }),
    );
  });
  if (shots.length > MAX_SCREENSHOTS)
    out.push(
      para(
        `${shots.length - MAX_SCREENSHOTS} more failure screenshot(s) are in the run folder and the HTML report.`,
      ),
    );
  if (failed.length)
    out.push(
      para(
        'Traces and videos of failed tests are in the HTML report (npm run report:html) and the run folder.',
      ),
    );
  return out;
}

const testName = (t: TestRecord) => `${t.suite ? `${t.suite} > ` : ''}${t.title}`;

function groupRows(tests: TestRecord[], key: (t: TestRecord) => string[]): CellValue[][] {
  const groups = new Map<string, TestRecord[]>();
  for (const t of tests) for (const k of key(t)) groups.set(k, [...(groups.get(k) ?? []), t]);
  return [...groups.entries()].map(([name, list]) => {
    const n = (o: string) => list.filter((t) => t.outcome === o).length;
    const executed = list.length - n('skipped');
    return [
      name,
      list.length,
      n('passed'),
      n('failed'),
      n('flaky'),
      n('skipped'),
      executed ? `${Math.round(((n('passed') + n('flaky')) / executed) * 1000) / 10}%` : '-',
    ];
  });
}

export async function writeWordReport(
  summary: RunSummary,
  branding: Branding,
  file: string,
  root = PATHS.root,
): Promise<void> {
  const t = summary.totals;
  const failed = summary.tests.filter((x) => x.outcome === 'failed');
  const flaky = summary.tests.filter((x) => x.outcome === 'flaky');
  const slowest = [...summary.tests]
    .filter((x) => x.outcome !== 'skipped')
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 10);
  const withA11y = summary.tests.filter((x) => x.a11yViolations !== undefined);
  const withLcp = summary.tests.filter((x) => x.lcpMs !== undefined);
  const date = new Date(summary.finishedAt).toLocaleString('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const cover = [
    ...logo(branding, root),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 300 },
      children: [new TextRun({ text: branding.TITLE, bold: true, size: 48, color: COLORS.primary })],
    }),
    ...[branding.CLIENT, branding.PROJECT]
      .filter(Boolean)
      .map(
        (v) =>
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: v, size: 32 })] }),
      ),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400 },
      children: [
        new TextRun({ text: `Environment: ${summary.environment}   |   Run: ${summary.runId}`, size: 22 }),
      ],
    }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: date, size: 22 })] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600 },
      border: { top: { style: BorderStyle.SINGLE, size: 6, color: COLORS.primary, space: 4 } },
      children: [
        new TextRun({
          text: `Result: ${summary.outcome}`,
          bold: true,
          size: 36,
          color: summary.outcome === 'PASSED' ? '2E7D32' : 'C62828',
        }),
      ],
    }),
    ...[
      branding.PREPARED_BY && `Prepared by: ${branding.PREPARED_BY}`,
      branding.AUTHOR && `Author: ${branding.AUTHOR}`,
    ]
      .filter(Boolean)
      .map(
        (v) =>
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200 },
            children: [new TextRun({ text: v || '', size: 22 })],
          }),
      ),
    ...(branding.CLASSIFICATION
      ? [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 600 },
            children: [new TextRun({ text: branding.CLASSIFICATION, italics: true, size: 20 })],
          }),
        ]
      : []),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const body = [
    h1('1. Executive summary'),
    para(
      `The end-to-end suite${summary.suite ? ` '${summary.suite}'` : ''} ran against ${summary.environment} (apps: ${
        (summary.apps ?? [])
          .filter((a) => a.enabled)
          .map((a) => a.displayName)
          .join(', ') || 'none enabled'
      }) ` +
        `on ${date} and ${summary.outcome === 'PASSED' ? 'PASSED' : 'FAILED'}. ${t.total} tests: ${t.passed} passed, ${t.failed} failed, ` +
        `${t.flaky} flaky (passed on retry) and ${t.skipped} skipped, a pass rate of ${t.passRate}%. The quality gate ${summary.gate.status}.`,
    ),
    ...summary.failureReasons.map((r) => bullet(r)),
    table(
      ['Total', 'Passed', 'Failed', 'Flaky', 'Skipped', 'Pass rate', 'Duration', 'Quality gate'],
      [
        [
          t.total,
          t.passed,
          t.failed,
          t.flaky,
          t.skipped,
          `${t.passRate}%`,
          `${(summary.durationMs / 60000).toFixed(1)} min`,
          summary.gate.status,
        ],
      ],
      [10, 10, 10, 10, 10, 14, 14, 22],
      7,
    ),
    h1('2. Quality gate'),
    para(`Rules from ${path.basename(summary.gate.file)} for environment '${summary.environment}'.`),
    summary.gate.results.length
      ? table(
          ['Rule', 'Scope', 'Threshold', 'Actual', 'Status'],
          summary.gate.results.map((r) => [r.name, r.filter, r.threshold, r.actual ?? 'no data', r.status]),
          [36, 20, 16, 14, 14],
          4,
        )
      : para('No quality gate rules were evaluated.'),
    h1('3. Results by application and project'),
    table(
      ['Application', 'Total', 'Passed', 'Failed', 'Flaky', 'Skipped', 'Pass rate'],
      groupRows(summary.tests, (x) => [x.app || '(framework)']),
      [28, 12, 12, 12, 12, 12, 12],
    ),
    para(''),
    table(
      ['Project', 'Total', 'Passed', 'Failed', 'Flaky', 'Skipped', 'Pass rate'],
      groupRows(summary.tests, (x) => [x.project]),
      [28, 12, 12, 12, 12, 12, 12],
    ),
    h1('4. Results by tag'),
    table(
      ['Tag', 'Total', 'Passed', 'Failed', 'Flaky', 'Skipped', 'Pass rate'],
      groupRows(summary.tests, (x) => (x.tags.length ? x.tags : ['(untagged)'])),
      [28, 12, 12, 12, 12, 12, 12],
    ),
    h1('5. Failed tests'),
    failed.length
      ? table(
          ['Project', 'Test', 'Location', 'Error', 'Screenshot'],
          failed.map((x) => [
            x.project,
            testName(x),
            `${x.file}:${x.line}`,
            (x.error ?? '').split('\n').slice(0, 6).join(' ').slice(0, 600),
            x.evidence?.screenshot
              ? `Figure ${failed.filter((f) => f.evidence?.screenshot).indexOf(x) + 1}`
              : '-',
          ]),
          [12, 26, 18, 32, 12],
        )
      : para('No tests failed.'),
    ...failureScreenshots(failed, root),
    h1('6. Flaky tests'),
    flaky.length
      ? table(
          ['Project', 'Test', 'Retries', 'First error'],
          flaky.map((x) => [
            x.project,
            testName(x),
            x.retries,
            (x.error ?? '').split('\n')[0]?.slice(0, 300) ?? '',
          ]),
          [14, 40, 10, 36],
        )
      : para('No flaky tests: every test that passed, passed on its first attempt.'),
    h1('7. Slowest tests'),
    table(
      ['Project', 'Test', 'Duration (s)', 'Outcome'],
      slowest.map((x) => [x.project, testName(x), (x.durationMs / 1000).toFixed(1), x.outcome]),
      [14, 56, 15, 15],
      3,
    ),
    h1('8. Accessibility and web performance'),
    withA11y.length
      ? table(
          ['Test', 'Blocking violations'],
          withA11y.map((x) => [testName(x), x.a11yViolations ?? 0]),
          [75, 25],
        )
      : para('No accessibility scans ran in this suite.'),
    para(''),
    withLcp.length
      ? table(
          ['Test', 'Largest contentful paint (ms)'],
          withLcp.map((x) => [testName(x), x.lcpMs ?? '']),
          [75, 25],
        )
      : para('No web performance measurements ran in this suite.'),
    h1('9. Execution details'),
    table(
      ['Item', 'Value'],
      [
        ['Run id', summary.runId],
        ['Environment', summary.environment],
        ['Applications', appsText(summary)],
        ['Started / finished', `${summary.startedAt} / ${summary.finishedAt}`],
        ['Projects', summary.projects.join(', ')],
        ['Workers', summary.workers],
        ['Git', `${summary.git.branch ?? '-'} @ ${summary.git.commit ?? '-'}`],
        [
          'Host',
          `${summary.host.os}, Node ${summary.host.node}, Playwright ${summary.host.playwright}${summary.host.ci ? ', CI' : ''}`,
        ],
        ...Object.entries(summary.artifacts).map(([k, v]) => [`Artifact: ${k}`, v]),
      ],
      [30, 70],
    ),
    para(''),
    para(
      'Traces, screenshots and videos of failed tests are in the HTML report. Open it with: npm run report:html',
    ),
  ];

  const headerText = [branding.CLIENT, branding.PROJECT].filter(Boolean).join(' - ') || branding.TITLE;
  const doc = new Document({
    creator: branding.AUTHOR || branding.PREPARED_BY || 'Playwright E2E framework',
    title: `${branding.TITLE} - ${summary.runId}`,
    styles: { default: { document: { run: { font: 'Calibri', size: 20 } } } },
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: headerText, size: 16, color: '7F7F7F' })],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${branding.CLASSIFICATION ? `${branding.CLASSIFICATION}   |   ` : ''}Page `,
                    size: 16,
                  }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16 }),
                  new TextRun({ text: ' of ', size: 16 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16 }),
                ],
              }),
            ],
          }),
        },
        children: [...cover, ...body],
      },
    ],
  });
  fs.writeFileSync(file, await Packer.toBuffer(doc));
}
