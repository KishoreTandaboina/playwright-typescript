import path from 'node:path';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { PATHS, runtimeEnv } from './env';
import { redact } from './redact';

export const LOG_DIR = path.resolve(PATHS.root, runtimeEnv().E2E_LOG_DIR ?? PATHS.logs);

const redactFormat = winston.format((info) => {
  info.message = redact(info.message);
  for (const key of Object.keys(info)) {
    if (key !== 'message' && key !== 'level') info[key] = redactValue(info[key]);
  }
  return info;
});

function redactValue(value: unknown): unknown {
  if (value === undefined || value === null || typeof value === 'number' || typeof value === 'boolean')
    return value;
  const text = redact(value);
  if (typeof value === 'string') return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const consoleFormat = winston.format.printf(({ level, message, timestamp, scope }) => {
  return `${timestamp as string} ${level} [${(scope as string | undefined) ?? 'e2e'}] ${message as string}`;
});

function createRootLogger(): winston.Logger {
  const vars = runtimeEnv();
  const transports: winston.transport[] = [
    new DailyRotateFile({
      dirname: LOG_DIR,
      filename: 'framework-%DATE%.jsonl',
      datePattern: 'YYYYMMDD',
      maxFiles: vars.E2E_LOG_RETENTION,
      level: vars.LOG_FILE_LEVEL,
      format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    }),
  ];
  // Inside test workers Playwright's reporters own the console, so only warnings and errors are echoed there.
  const consoleLevel = vars.LOG_CONSOLE_LEVEL ?? (process.env.TEST_WORKER_INDEX ? 'warn' : vars.LOG_LEVEL);
  if (consoleLevel !== 'off') {
    transports.push(
      new winston.transports.Console({
        level: consoleLevel,
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.timestamp({ format: 'HH:mm:ss.SSS' }),
          consoleFormat,
        ),
      }),
    );
  }
  return winston.createLogger({
    level: 'debug',
    format: redactFormat(),
    defaultMeta: {
      runId: process.env.E2E_RUN_ID,
      env: vars.TEST_ENV,
      worker: process.env.TEST_WORKER_INDEX,
    },
    transports,
  });
}

let root: winston.Logger | undefined;

type Meta = Record<string, unknown>;
type Level = 'debug' | 'info' | 'warn' | 'error';

/** Framework logger: redacted, structured, and optionally mirrored to a sink (used for per-test logs). */
export interface Logger {
  debug(message: string, meta?: Meta): void;
  info(message: string, meta?: Meta): void;
  warn(message: string, meta?: Meta): void;
  error(message: string, meta?: Meta): void;
  child(meta: Meta): Logger;
}

export function getLogger(scope = 'e2e', meta: Meta = {}, sink?: (line: string) => void): Logger {
  root ??= createRootLogger();
  const target = root.child({ scope, ...meta });
  const write = (level: Level) => (message: string, extra?: Meta) => {
    target.log(level, message, extra ?? {});
    if (sink) {
      const scopeLabel = (meta.scope as string | undefined) ?? scope;
      sink(
        `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scopeLabel}] ${redact(message)}${extra && Object.keys(extra).length ? ` ${redact(extra)}` : ''}`,
      );
    }
  };
  return {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    child: (childMeta) =>
      getLogger((childMeta.scope as string | undefined) ?? scope, { ...meta, ...childMeta }, sink),
  };
}
