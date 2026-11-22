// env.ts — parse + fail-fast env config (conventions/06: 100% env-var, no
// silent fallback for secrets).
// REDIS_URL thiếu → in-memory lock store (log warn LỚN ở server.ts boot —
// pattern content-svc dual-mode). LOCK_TTL_SECONDS = doltech TIMEOUT_SECONDS.
export interface Env {
  port: number;
  jwtSecret: string;
  corsDevOrigin: string; // empty = deny-by-default (conventions/07)
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** REDIS_URL — có = redis mode; không = in-memory mock (dev/test nhanh). */
  redisUrl?: string;
  /** Lock TTL giây — doltech TIMEOUT_SECONDS=30 (endAt = now + 30s). */
  lockTtlSeconds: number;
}

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const missing: string[] = [];
  const need = (name: string): string => {
    const v = source[name];
    if (!v || v.trim() === '') missing.push(name);
    return v ?? '';
  };

  const port = Number(need('PORT') || '3007');
  const jwtSecret = need('JWT_SECRET');
  const logLevelRaw = source.LOG_LEVEL ?? 'info';
  const redisUrl = source.REDIS_URL && source.REDIS_URL.trim() !== '' ? source.REDIS_URL : undefined;
  const lockTtlSeconds = Number(source.LOCK_TTL_SECONDS ?? '30');

  if (Number.isNaN(port) || port <= 0) {
    throw new Error('PORT invalid: "' + source.PORT + '" (conventions/05: collab-svc = 3007)');
  }
  if (!LEVELS.includes(logLevelRaw as Env['logLevel'])) {
    throw new Error('LOG_LEVEL invalid: "' + logLevelRaw + '" (debug|info|warn|error)');
  }
  if (Number.isNaN(lockTtlSeconds) || lockTtlSeconds <= 0) {
    throw new Error('LOCK_TTL_SECONDS invalid: "' + source.LOCK_TTL_SECONDS + '" (doltech TIMEOUT_SECONDS=30)');
  }
  if (missing.length > 0) {
    throw new Error('Missing required env vars: ' + missing.join(', ') + ' (platform/.env.example)');
  }

  return {
    port,
    jwtSecret,
    corsDevOrigin: source.CORS_DEV_ORIGIN ?? '',
    logLevel: logLevelRaw as Env['logLevel'],
    redisUrl,
    lockTtlSeconds,
  };
}
