// env.ts — parse + fail-fast env config (conventions/06: 100% env-var, no silent
// fallback for secrets).
// Dual-mode theo pattern content-svc: DATABASE_URL CÓ → DB mode (schema `lms`,
// migrations chạy lúc boot); KHÔNG → mock in-memory (dev nhanh + test — log warn
// LỚN ở boot, không im lặng).
// KHÔNG KAFKA_BROKERS: khung khởi điểm không có write side async — SF-3 (story
// sau) thêm outbox/consumer theo conventions/09 khi cần.
export interface Env {
  port: number;
  jwtSecret: string;
  corsDevOrigin: string; // empty = deny-by-default (conventions/07)
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** DATABASE_URL — có = DB mode (schema `lms`, migrations chạy lúc boot). */
  databaseUrl?: string;
}

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const missing: string[] = [];
  const need = (name: string): string => {
    const v = source[name];
    if (!v || v.trim() === '') missing.push(name);
    return v ?? '';
  };

  const port = Number(need('PORT') || '3006');
  const jwtSecret = need('JWT_SECRET');
  const logLevelRaw = source.LOG_LEVEL ?? 'info';
  const databaseUrl = source.DATABASE_URL && source.DATABASE_URL.trim() !== '' ? source.DATABASE_URL : undefined;

  if (Number.isNaN(port) || port <= 0) {
    throw new Error('PORT invalid: "' + source.PORT + '" (conventions/05: lms-svc = 3006)');
  }
  if (!LEVELS.includes(logLevelRaw as Env['logLevel'])) {
    throw new Error('LOG_LEVEL invalid: "' + logLevelRaw + '" (debug|info|warn|error)');
  }
  if (missing.length > 0) {
    throw new Error('Missing required env vars: ' + missing.join(', ') + ' (platform/.env.example)');
  }

  return {
    port,
    jwtSecret,
    corsDevOrigin: source.CORS_DEV_ORIGIN ?? '',
    logLevel: logLevelRaw as Env['logLevel'],
    databaseUrl,
  };
}
