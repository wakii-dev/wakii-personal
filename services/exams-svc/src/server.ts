// server.ts — boot entry: env fail-fast (conventions/06) → dual-mode store:
//   DATABASE_URL có  → postgres: runMigrations (partitioned exams schema §12.3
//                      L0) + PgAttemptsRepo + seed active forms + relay (outbox →
//                      exam-events) + scoring worker (exam.submitted → exam.scored)
//   DATABASE_URL không → mock in-memory (T3 fallback — compose chưa wire DB;
//                      platform wiring là đầu việc platform/**, goal-state AGENT RULES)
// → FormCache prewarm (start-herd, Appendix C) → listen PORT (conventions/05).
// Kafka lazy-connect (conventions/09 rule 1): KAFKA_BROKERS thiếu → relay +
// worker không start, service vẫn boot; broker sập → warn + retry, không crash.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { count } from 'drizzle-orm';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { examsSvcLogger } from './logger.js';
import type { LogFn } from './types/log.js';
import type { AttemptsStore } from './attempts.store.js';
import { AttemptsRepo } from './attempts.repo.js';
import { MOCK_FORMS, findForm } from './forms.data.js';
import { FormCache } from './forms.cache.js';
import { createDb, closeDb, type Db } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { PgAttemptsRepo } from './db/repo.pg.js';
import { attempts } from './db/schema.js';
import { OutboxRelay, DrizzleOutboxStore, KafkaEventPublisher } from './outbox-relay.js';
import { DLQ_TOPIC, ScoringWorker } from './scoring/worker.js';
import { AutosaveConsumer } from './autosave/consumer.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = examsSvcLogger(env.logLevel);
  const log: LogFn = (level, msg, fields) => logger[level](fields ?? {}, msg);

  // Start-herd cache (Appendix C): active forms prewarm TRƯỚC listen; loader
  // hiện là mock question bank — DB `exams.test_forms` thay vào (task sau).
  const forms = new FormCache(async (formId) => findForm(formId) ?? null);
  await forms.prewarm(MOCK_FORMS.map((f) => f.id));

  let db: Db | null = null;
  let relay: OutboxRelay | null = null;
  let worker: ScoringWorker | null = null;
  let autosave: AutosaveConsumer | null = null;
  let repo: AttemptsStore;
  let readiness: () => Promise<void>;

  if (env.databaseUrl) {
    // ── DB mode (T4) ──────────────────────────────────────────────────────────
    db = createDb(env.databaseUrl);
    const ran = await runMigrations(db.db, resolve(dirname(fileURLToPath(import.meta.url)), 'db/migrations'));
    logger.info({ applied: ran }, 'exams migrations applied');

    const pgRepo = new PgAttemptsRepo(db.db);
    await pgRepo.seedActiveForms(MOCK_FORMS);
    repo = pgRepo;

    readiness = async () => {
      await db!.pool.query('select 1'); // postgres sống (conventions/02 rule 2)
      const rows = await db!.db.select({ n: count() }).from(attempts);
      if (!rows[0] || rows[0].n === 0) throw new Error('attempts chưa seed');
    };

    if (env.kafkaBrokers.length > 0) {
      const publisher = new KafkaEventPublisher(env.kafkaBrokers, log);
      relay = new OutboxRelay(new DrizzleOutboxStore(db.db), publisher, log);
      relay.start();
      worker = new ScoringWorker(
        env.kafkaBrokers,
        {
          score: async (attemptId) => {
            await pgRepo.scoreSubmission(attemptId, async (formId) => forms.get(formId));
          },
          // DLQ chung boilerplate (conventions/09 rule 7): message gốc + metadata
          dlq: { send: (value) => publisher.send(DLQ_TOPIC, [{ key: null, value }]) },
        },
        log,
      );
      void worker.start().catch((err: unknown) => {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, 'scoring worker crashed');
      });
      // S3a-T5: autosave consumer (topic `session-events` — buffer 5s/50 của
      // exam-session-svc → upsert exams.answers). Cùng lazy-connect rules.
      autosave = new AutosaveConsumer(
        env.kafkaBrokers,
        {
          apply: (attemptId, events) => pgRepo.applyAutosaveBatch(attemptId, events),
          dlq: { send: (value) => publisher.send(DLQ_TOPIC, [{ key: null, value }]) },
        },
        log,
      );
      void autosave.start().catch((err: unknown) => {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, 'autosave consumer crashed');
      });
    } else {
      logger.warn('KAFKA_BROKERS trống — outbox relay + scoring worker KHÔNG start (lazy-connect, conventions/09 r1)');
    }
  } else {
    // ── Mock mode (no DATABASE_URL) — T3 fallback, log LỚN để không im lặng ──
    logger.warn('DATABASE_URL trống — exams-svc chạy MOCK in-memory (không durable-accept thật, không outbox)');
    const mockRepo = new AttemptsRepo({ scoringDelayMs: env.scoringDelayMs, aiDelayMs: env.aiDelayMs });
    mockRepo.seedForForms(MOCK_FORMS);
    repo = mockRepo;
    readiness = async () => {
      if (mockRepo.size() === 0) throw new Error('attempts store chưa seed');
    };
  }

  const app = buildApp({ env, repo, forms, readiness });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    relay?.stop();
    await worker?.stop();
    await autosave?.stop();
    await app.close();
    if (db) await closeDb(db);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: '0.0.0.0' });
  logger.info(
    {
      port: env.port,
      mode: db ? 'postgres' : 'mock',
      forms: MOCK_FORMS.length,
      kafka: env.kafkaBrokers.length > 0,
    },
    'exams-svc listening',
  );
}

main().catch((err) => {
  // fail-fast boot (conventions/06 rule 6) — no silent fallback
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'exams-svc', msg: 'boot failed', err: err instanceof Error ? err.stack : String(err) }));
  process.exit(1);
});
