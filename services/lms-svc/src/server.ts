// server.ts — boot entry: env fail-fast (conventions/06) → dual-mode store:
//   DATABASE_URL có  → postgres: runMigrations (schema `lms`: courses/classes/
//                      assignments/memories) + PgLmsStore
//   DATABASE_URL không → mock in-memory (cùng CRUD semantics — dev nhanh + test;
//                      log warn LỚN, không im lặng)
// → listen PORT (conventions/05 — lms-svc 3006).
// KHÔNG Kafka/outbox: khung khởi điểm CRUD-only — SF-3 (story sau) thêm async
// write side theo conventions/09.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { lmsSvcLogger } from './logger.js';
import { InMemoryLmsStore } from './store.memory.js';
import type { LmsStore } from './repo.js';
import { createDb, closeDb, type Db } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { PgLmsStore } from './db/repo.pg.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = lmsSvcLogger(env.logLevel);

  let db: Db | null = null;
  let readiness: () => Promise<void>;
  let repo: LmsStore;

  if (env.databaseUrl) {
    // ── DB mode — schema `lms` ──────────────────────────────────────────────────
    db = createDb(env.databaseUrl);
    const ran = await runMigrations(db.db, resolve(dirname(fileURLToPath(import.meta.url)), 'db/migrations'));
    logger.info({ applied: ran }, 'lms migrations applied');

    const pgStore = new PgLmsStore(db.db);
    await pgStore.ready();
    repo = pgStore;

    readiness = async () => {
      await db!.pool.query('select 1'); // postgres sống (conventions/02 rule 2)
      await pgStore.ready(); // schema `lms` đã migrate
    };
  } else {
    // ── Mock mode (no DATABASE_URL) — log LỚN để không im lặng ────────────────
    logger.warn('DATABASE_URL trống — lms-svc chạy MOCK in-memory (không durable)');
    const mockRepo = new InMemoryLmsStore();
    await mockRepo.ready();
    repo = mockRepo;
    readiness = async () => {
      await mockRepo.ready();
    };
  }

  const app = buildApp({ env, repo, readiness });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    await app.close();
    if (db) await closeDb(db);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: '0.0.0.0' });
  logger.info({ port: env.port, mode: db ? 'postgres' : 'mock' }, 'lms-svc listening');
}

main().catch((err) => {
  // fail-fast boot (conventions/06 rule 6) — no silent fallback
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'lms-svc', msg: 'boot failed', err: err instanceof Error ? err.stack : String(err) }));
  process.exit(1);
});
