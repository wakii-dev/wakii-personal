// server.ts — boot entry: env fail-fast (conventions/06) → dual-mode store:
//   DATABASE_URL có  → postgres: runMigrations (schema `content`: pages/
//                      blog_posts/dictionary_entries) + PgContentStore +
//                      boot-seed corpus (seed.data.ts — idempotent ON CONFLICT)
//   DATABASE_URL không → mock in-memory (cùng corpus seed — compose chưa wire
//                      DB; log warn LỚN, không im lặng)
// → listen PORT (conventions/05 — content-svc 8084).
// KHÔNG Kafka/outbox: read-only serving — conventions/09 là nghĩa vụ của
// producer (mutation endpoints thuộc write side, chưa scope).
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { contentSvcLogger } from './logger.js';
import { InMemoryContentStore, type ContentStore } from './repo.js';
import { createDb, closeDb, type Db } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { PgContentStore } from './db/repo.pg.js';
import { SEED_PAGES, SEED_BLOGS, SEED_DICTIONARY } from './seed.data.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = contentSvcLogger(env.logLevel);

  let db: Db | null = null;
  let repo: ContentStore;
  let readiness: () => Promise<void>;

  if (env.databaseUrl) {
    // ── DB mode — schema `content` ─────────────────────────────────────────────
    db = createDb(env.databaseUrl);
    const ran = await runMigrations(db.db, resolve(dirname(fileURLToPath(import.meta.url)), 'db/migrations'));
    logger.info({ applied: ran }, 'content migrations applied');

    const pgStore = new PgContentStore(db.db);
    await pgStore.seed(SEED_PAGES, SEED_BLOGS, SEED_DICTIONARY);
    repo = pgStore;

    readiness = async () => {
      await db!.pool.query('select 1'); // postgres sống (conventions/02 rule 2)
      await pgStore.ready(); // content đã seed (count pages > 0)
    };
  } else {
    // ── Mock mode (no DATABASE_URL) — log LỚN để không im lặng ────────────────
    logger.warn('DATABASE_URL trống — content-svc chạy MOCK in-memory (corpus seed, không durable)');
    const mockRepo = new InMemoryContentStore();
    await mockRepo.seed(SEED_PAGES, SEED_BLOGS, SEED_DICTIONARY);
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
  logger.info(
    { port: env.port, mode: db ? 'postgres' : 'mock', pages: SEED_PAGES.length, blogs: SEED_BLOGS.length, dictionary: SEED_DICTIONARY.length },
    'content-svc listening',
  );
}

main().catch((err) => {
  // fail-fast boot (conventions/06 rule 6) — no silent fallback
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'content-svc', msg: 'boot failed', err: err instanceof Error ? err.stack : String(err) }));
  process.exit(1);
});
