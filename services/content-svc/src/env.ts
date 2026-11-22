// env.ts — parse + fail-fast env config (conventions/06: 100% env-var, no silent
// fallback for secrets).
// Dual-mode theo pattern exams-svc: DATABASE_URL CÓ → DB mode (schema `content`,
// migrations chạy lúc boot); KHÔNG → mock in-memory (seed cùng nguồn
// src/seed.data.ts — compose chưa wire DB / dev nhanh). DATABASE_URL thiếu =
// log warn LỚN ở boot (không im lặng).
// KHÔNG KAFKA_BROKERS: content-svc là read-only serving (chưa có write side)
// → không producer/consumer → conventions/09 không áp dụng (outbox là nghĩa vụ
// của producer; note trong README).
export interface Env {
  port: number;
  jwtSecret: string;
  corsDevOrigin: string; // empty = deny-by-default (conventions/07)
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** DATABASE_URL — có = DB mode (schema `content`, migrations chạy lúc boot). */
  databaseUrl?: string;
  /** Default locale cho page variant fallback (doltech landings: vi). */
  defaultLocale: string;
  /** Default region cho page variant fallback (doltech +china/+global hosts: global). */
  defaultRegion: string;
}

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const missing: string[] = [];
  const need = (name: string): string => {
    const v = source[name];
    if (!v || v.trim() === '') missing.push(name);
    return v ?? '';
  };

  const port = Number(need('PORT') || '8084');
  const jwtSecret = need('JWT_SECRET');
  const logLevelRaw = source.LOG_LEVEL ?? 'info';
  const databaseUrl = source.DATABASE_URL && source.DATABASE_URL.trim() !== '' ? source.DATABASE_URL : undefined;
  const defaultLocale = source.CONTENT_DEFAULT_LOCALE ?? 'vi';
  const defaultRegion = source.CONTENT_DEFAULT_REGION ?? 'global';

  if (Number.isNaN(port) || port <= 0) {
    throw new Error('PORT invalid: "' + source.PORT + '" (conventions/05: content-svc = 8084)');
  }
  if (!LEVELS.includes(logLevelRaw as Env['logLevel'])) {
    throw new Error('LOG_LEVEL invalid: "' + logLevelRaw + '" (debug|info|warn|error)');
  }
  if (defaultLocale.trim() === '' || defaultRegion.trim() === '') {
    throw new Error('CONTENT_DEFAULT_LOCALE / CONTENT_DEFAULT_REGION không được rỗng');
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
    defaultLocale,
    defaultRegion,
  };
}
