// env.ts — parse + fail-fast env config (conventions/06: 100% env-var, không
// fallback im lặng cho secret). FIREBASE_PROJECT_ID có default placeholder là
// CHỦ ĐÍCH (goal-state CHỜ-BẠN #2: project id thật chỉ biết lúc cutover —
// compose vẫn set tường minh qua ${FB_PROJECT_ID:-wakii-demo}); JWKS URL mặc
// định là endpoint Google thật nên compose không cần set.
export interface Env {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  /** Firebase project id — ghép iss/aud `https://securetoken.google.com/<id>`. */
  firebaseProjectId: string;
  /** JWKS endpoint — default Google; test override bằng http://127.0.0.1 fixture. */
  firebaseJwksUrl: string;
  corsDevOrigin: string; // rỗng = deny-by-default (conventions/07)
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export const DEFAULT_FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const missing: string[] = [];
  const need = (name: string): string => {
    const v = source[name];
    if (!v || v.trim() === '') missing.push(name);
    return v ?? '';
  };

  const portRaw = source.PORT;
  const port = Number(portRaw || '8091');
  const databaseUrl = need('DATABASE_URL');
  const jwtSecret = need('JWT_SECRET');
  const logLevelRaw = source.LOG_LEVEL ?? 'info';

  if (Number.isNaN(port) || port <= 0) {
    throw new Error(`PORT invalid: "${portRaw}" (conventions/05: auth-bridge = 8091)`);
  }
  if (!LEVELS.includes(logLevelRaw as Env['logLevel'])) {
    throw new Error(`LOG_LEVEL invalid: "${logLevelRaw}" (debug|info|warn|error)`);
  }
  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(', ')} (platform/.env.example)`);
  }

  return {
    port,
    databaseUrl,
    jwtSecret,
    firebaseProjectId: (source.FIREBASE_PROJECT_ID ?? 'wakii-demo').trim(),
    firebaseJwksUrl: (source.FIREBASE_JWKS_URL ?? DEFAULT_FIREBASE_JWKS_URL).trim(),
    corsDevOrigin: source.CORS_DEV_ORIGIN ?? '',
    logLevel: logLevelRaw as Env['logLevel'],
  };
}
