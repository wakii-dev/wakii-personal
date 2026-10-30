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
import {
  loadCutoverFlags,
  resolveReadSource,
  type CutoverFlags,
} from './sync/flags.js';
import { HttpLegacyBridge, type LegacyBridgeClient } from './sync/legacy-bridge.js';
import { LegacyMirrorWorker } from './sync/legacy-mirror.js';
import { DrizzleSyncStore } from './sync/stores.js';
import { AutosaveConsumer } from './autosave/consumer.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = examsSvcLogger(env.logLevel);
  const log: LogFn = (level, msg, fields) => logger[level](fields ?? {}, msg);

  // Cutover flags (S3a T6/T7 — docs/runbooks/s3a-cutover.md): default-off nếu
  // env không set (captain DoD). dualWrite=true thiếu bridge → loadCutoverFlags
  // throw (fail-fast boot — mirror không được chạy thiếu đích).
  const flags: CutoverFlags = loadCutoverFlags();
  const bridge: LegacyBridgeClient | null = flags.legacyBridgeUrl
    ? new HttpLegacyBridge(flags.legacyBridgeUrl, flags.legacyBridgeToken)
    : null;
  if (flags.readSource === 'legacy' && !bridge) {
    logger.warn(
      'EXAMS_READ_SOURCE=legacy nhưng EXAMS_LEGACY_BRIDGE_URL trống — dev-mode: reads serve DB mới (soak thật cần legacy bridge — runbook s3a-cutover.md §Local rehearse)',
    );
  }
  // Reads per-user (T6 Step 2 "reads still legacy" → T7 vertical-wide = new).
  const readSourceFor = (userId: string): 'legacy' | 'new' => {
    const source = resolveReadSource(flags, userId);
    return source === 'legacy' && !bridge ? 'new' : source;
  };
  const legacyReader = bridge
    ? async (attemptId: string) => bridge.getAttempt(attemptId)
    : undefined;

  // Start-herd cache (Appendix C): active forms prewarm TRƯỚC listen; loader
  // hiện là mock question bank — DB `exams.test_forms` thay vào (task sau).
  const forms = new FormCache(async (formId) => findForm(formId) ?? null);
  await forms.prewarm(MOCK_FORMS.map((f) => f.id));

  let db: Db | null = null;
  let relay: OutboxRelay | null = null;
  let worker: ScoringWorker | null = null;
  let mirror: LegacyMirrorWorker | null = null;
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

      // Dual-write mirror (S3a T6 Step 2) — worker start BẤKỂ flag (roll-back
      // instant: flag off = per-message no-op + commit, không mất offset).
      const syncStore = new DrizzleSyncStore(db.db);
      mirror = new LegacyMirrorWorker(
        env.kafkaBrokers,
        {
          dualWriteOn: () => flags.dualWrite,
          bridge: bridge ?? {
            // Không bridge mà worker vẫn chạy: dualWriteOn() false (default) →
            // không bao giờ gọi tới. Phòng vệ: throw rõ nếu config sai trạng thái.
            mirrorSubmission: async () => {
              throw new Error('legacy bridge chưa cấu hình nhưng EXAMS_DUAL_WRITE=true? (loadCutoverFlags đã chặn)');
            },
          },
          recordMirrored: (attemptId, submissionId) => syncStore.recordMirrored(attemptId, submissionId),
          // DLQ chung boilerplate (conventions/09 rule 7) — cùng pattern scoring.
          dlq: { send: (value) => publisher.send(DLQ_TOPIC, [{ key: null, value }]) },
        },
        log,
      );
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
      void mirror.start().catch((err: unknown) => {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, 'legacy-mirror worker crashed');
      });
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

  const app = buildApp({ env, repo, forms, readiness, sync: { readSourceFor, legacyReader } });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    relay?.stop();
    await worker?.stop();
    await mirror?.stop();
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
      dualWrite: flags.dualWrite,
      pilotStage: flags.pilotStage,
      readSource: flags.readSource,
      legacyBridge: Boolean(bridge),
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
