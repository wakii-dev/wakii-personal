// logger.ts — pino JSON shape chung (conventions/03): ts ISO-8601 UTC ms,
// level, service, msg, requestId. REDACT: idToken/authorization/refreshToken
// tuyệt đối không vào log (mirror auth-svc logger).
import pino from 'pino';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export function authBridgeLogger(level: LogLevel = 'info'): pino.Logger {
  return pino({
    level,
    base: { service: 'auth-bridge' },
    timestamp: () => `,"ts":"${new Date().toISOString()}"`,
    redact: {
      paths: [
        'authorization',
        'req.headers.authorization',
        'idToken',
        '*.idToken',
        'token',
        '*.token',
        'refreshToken',
        '*.refreshToken',
        'refresh_token',
        '*.refresh_token',
      ],
      censor: '[REDACTED]',
    },
  });
}
