import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { z } from 'zod';
import type { Logger } from '@utils/logger';
import { redact, redactObject } from '@utils/redact';
import { sleep } from '@utils/retry';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';

export interface RequestOptions {
  params?: Record<string, string | number | boolean>;
  headers?: Record<string, string>;
  data?: unknown;
  /** Expected status code(s). A mismatch throws with the (redacted) response body. */
  expectStatus?: number | number[];
  /** Retry transient failures (429, 502, 503, 504, network errors). Defaults to true for idempotent methods only. */
  retry?: boolean;
  timeoutMs?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiResult<T> {
  status: number;
  headers: Record<string, string>;
  body: T;
  durationMs: number;
  response: APIResponse;
}

const TRANSIENT = new Set([429, 502, 503, 504]);
const IDEMPOTENT = new Set<Method>(['GET', 'HEAD', 'PUT', 'DELETE']);

/**
 * Thin, typed wrapper over Playwright's APIRequestContext: structured redacted logging, timing,
 * status assertions, schema validation and safe retries of transient failures.
 */
export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly log: Logger,
    private readonly maxAttempts = 3,
  ) {}

  async send<T = unknown>(method: Method, url: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    const retry = options.retry ?? IDEMPOTENT.has(method);
    const attempts = retry ? this.maxAttempts : 1;
    for (let attempt = 1; ; attempt++) {
      const started = Date.now();
      let response: APIResponse;
      try {
        response = await this.request.fetch(url, {
          method,
          params: options.params,
          headers: options.headers,
          data: options.data,
          timeout: options.timeoutMs,
          failOnStatusCode: false,
        });
      } catch (error) {
        if (attempt < attempts) {
          this.log.warn(
            `${method} ${url} network error, retry ${attempt}/${attempts - 1}: ${redact((error as Error).message)}`,
          );
          await sleep(300 * 2 ** attempt);
          continue;
        }
        throw new ApiError(`${method} ${url} failed: ${redact((error as Error).message)}`);
      }
      const durationMs = Date.now() - started;
      const status = response.status();
      if (TRANSIENT.has(status) && attempt < attempts) {
        const retryAfter = Number(response.headers()['retry-after']);
        const delay =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 10_000)
            : 300 * 2 ** attempt;
        this.log.warn(`${method} ${url} -> ${status}, retry ${attempt}/${attempts - 1} in ${delay} ms`);
        await sleep(delay);
        continue;
      }
      const raw = await response.text();
      let body: unknown = raw;
      if ((response.headers()['content-type'] ?? '').includes('json') && raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = raw;
        }
      }
      this.log.info(`${method} ${response.url()} -> ${status} in ${durationMs} ms`, {
        request: options.data === undefined ? undefined : redactObject(options.data),
      });
      const expected = options.expectStatus === undefined ? undefined : [options.expectStatus].flat();
      if (expected && !expected.includes(status)) {
        throw new ApiError(
          `${method} ${url}: expected status ${expected.join(' or ')} but got ${status}. Body: ${redact(raw).slice(0, 2000)}`,
          status,
        );
      }
      return { status, headers: response.headers(), body: body as T, durationMs, response };
    }
  }

  get<T = unknown>(url: string, options?: RequestOptions) {
    return this.send<T>('GET', url, options);
  }
  post<T = unknown>(url: string, data: unknown, options?: RequestOptions) {
    return this.send<T>('POST', url, { ...options, data });
  }
  put<T = unknown>(url: string, data: unknown, options?: RequestOptions) {
    return this.send<T>('PUT', url, { ...options, data });
  }
  patch<T = unknown>(url: string, data: unknown, options?: RequestOptions) {
    return this.send<T>('PATCH', url, { ...options, data });
  }
  delete<T = unknown>(url: string, options?: RequestOptions) {
    return this.send<T>('DELETE', url, options);
  }

  /** Validates a body against a zod schema and returns the typed value, with a readable error listing every issue. */
  static parse<S extends z.ZodType>(schema: S, body: unknown, what = 'response body'): z.infer<S> {
    const result = schema.safeParse(body);
    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('\n');
      throw new ApiError(`Schema validation failed for ${what}:\n${issues}`);
    }
    return result.data;
  }
}
