/**
 * Masks secrets in any text that leaves the process: logs, attachments, reports and console output.
 * Values are registered from the secrets store at load time; well-known secret shapes are masked by pattern.
 */
export const MASK = '***REDACTED***';

const registeredValues = new Set<string>();

const SECRET_NAME =
  /(pass(word|wd)?|pwd|secret|token|api[_-]?key|client[_-]?secret|private[_-]?key|credential|session[_-]?id)/i;

const PATTERNS: Array<[RegExp, string]> = [
  [
    /\b(authorization|proxy-authorization)(["']?\s*[:=]\s*["']?)(?:(?:bearer|basic|token)\s+)?[^\s"',;}]+/gi,
    `$1$2${MASK}`,
  ],
  [/\b(cookie|set-cookie)(["']?\s*[:=]\s*["']?)[^\r\n"]+/gi, `$1$2${MASK}`],
  [/\bbearer\s+[A-Za-z0-9\-._~+/]+=*/gi, `Bearer ${MASK}`],
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g, MASK],
  [
    /\b([\w.-]*(?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|client[_-]?secret)[\w.-]*)(["']?\s*[:=]\s*["']?)([^"'&\s,;}]+)/gi,
    `$1$2${MASK}`,
  ],
  [/(\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)[^@\s/]+@/gi, `$1${MASK}@`],
  [/\b(AccountKey|SharedAccessKey|sig)=([^;&\s]+)/g, `$1=${MASK}`],
];

/** Registers a secret value so it is masked wherever it appears. Very short values are ignored to avoid noise. */
export function registerSecret(value: string | undefined | null): void {
  if (typeof value === 'string' && value.length >= 4) registeredValues.add(value);
}

/** Registers the values of environment variables whose names look like secrets. */
export function registerSecretsFromEnv(env: NodeJS.ProcessEnv = process.env): void {
  for (const [name, value] of Object.entries(env)) {
    if (SECRET_NAME.test(name)) registerSecret(value);
  }
}

export function redact(input: unknown): string {
  let text = typeof input === 'string' ? input : safeStringify(input);
  text = redactRegistered(text);
  for (const [pattern, replacement] of PATTERNS) text = text.replace(pattern, replacement);
  return text;
}

/** Masks only registered secret values: safe to apply to structured files (JSON, XML) without changing their shape. */
export function redactRegistered(text: string): string {
  // Longest first, so a value containing another registered value is masked whole.
  for (const value of [...registeredValues].sort((a, b) => b.length - a.length)) {
    if (text.includes(value)) text = text.split(value).join(MASK);
  }
  return text;
}

export function hasRegisteredSecrets(): boolean {
  return registeredValues.size > 0;
}

/** Returns a deep copy with secret-named keys masked and every string value redacted. */
export function redactObject<T>(value: T): T {
  const walk = (node: unknown, key?: string): unknown => {
    if (key && SECRET_NAME.test(key) && node !== null && node !== undefined && node !== '') return MASK;
    if (typeof node === 'string') return redact(node);
    if (Array.isArray(node)) return node.map((item) => walk(item));
    if (node && typeof node === 'object') {
      return Object.fromEntries(
        Object.entries(node as Record<string, unknown>).map(([k, v]) => [k, walk(v, k)]),
      );
    }
    return node;
  };
  return walk(value) as T;
}

export function clearRegisteredSecrets(): void {
  registeredValues.clear();
}

function safeStringify(value: unknown): string {
  if (value instanceof Error)
    return `${value.name}: ${value.message}${value.stack ? `\n${value.stack}` : ''}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
