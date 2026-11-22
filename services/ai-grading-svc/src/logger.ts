// logger.ts — shared pino JSON shape (conventions/03): ts ISO-8601 UTC ms,
// level, service, msg, requestId. No console.log — everything goes through here.
import pino from 'pino';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export function aiGradingSvcLogger(level: LogLevel = 'info'): pino.Logger {
  return pino({
    level,
    base: { service: 'ai-grading-svc' },
    timestamp: () => ',"ts":"' + new Date().toISOString() + '"',
    // conventions/03: never log full JWT/password values
    redact: {
      paths: ['authorization', 'req.headers.authorization', 'password', '*.password', 'token', '*.token'],
      censor: '[REDACTED]',
    },
  });
}
