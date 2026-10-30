// env.ts — parse + fail-fast env config (conventions/06: 100% env-var, no silent
// fallback for secrets).
// T4 dual-mode: DATABASE_URL CÓ → DB-backed (durable-accept thật + outbox +
// scoring worker); KHÔNG → mock in-memory (compose hiện tại chưa wire DB —
// platform wiring là đầu việc platform). DATABASE_URL thiếu = log warn LỚN ở
// boot (không im lặng). KAFKA_BROKERS thiếu → relay + scoring worker KHÔNG
// start (lazy-connect, conventions/09 rule 1) — service vẫn boot.
export interface Env {
  port: number;
  jwtSecret: string;
  corsDevOrigin: string; // empty = deny-by-default (conventions/07)
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  /** DATABASE_URL — có = DB mode (schema `exams`, migrations chạy lúc boot). */
  databaseUrl?: string;
  /** KAFKA_BROKERS (comma-separated) — rỗng = relay + scoring worker không start. */
  kafkaBrokers: string[];
  /** Mock scoring (mock mode): ms từ submit đến khi các câu exact-score xong. */
  scoringDelayMs: number;
  /** Mock AI grading: ms THÊM sau scoring để record-audio chấm xong (partial → scored). */
  aiDelayMs: number;
}

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const missing: string[] = [];
  const need = (name: string): string => {
    const v = source[name];
    if (!v || v.trim() === '') missing.push(name);
    return v ?? '';
  };

  const port = Number(need('PORT') || '3004');
  const jwtSecret = need('JWT_SECRET');
  const logLevelRaw = source.LOG_LEVEL ?? 'info';
  const scoringDelayMs = Number(source.EXAMS_SCORING_DELAY_MS ?? '1000');
  const aiDelayMs = Number(source.EXAMS_AI_DELAY_MS ?? '2000');
  const databaseUrl = source.DATABASE_URL && source.DATABASE_URL.trim() !== '' ? source.DATABASE_URL : undefined;
  const kafkaBrokers = (source.KAFKA_BROKERS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (Number.isNaN(port) || port <= 0) {
    throw new Error('PORT invalid: "' + source.PORT + '" (conventions/05: exams-svc = 3004)');
  }
  if (!LEVELS.includes(logLevelRaw as Env['logLevel'])) {
    throw new Error('LOG_LEVEL invalid: "' + logLevelRaw + '" (debug|info|warn|error)');
  }
  if (Number.isNaN(scoringDelayMs) || scoringDelayMs < 0 || Number.isNaN(aiDelayMs) || aiDelayMs < 0) {
    throw new Error('EXAMS_SCORING_DELAY_MS / EXAMS_AI_DELAY_MS phải là số ms >= 0');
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
    kafkaBrokers,
    scoringDelayMs,
    aiDelayMs,
  };
}
