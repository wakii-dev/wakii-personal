// server.ts — boot entry: env fail-fast (conventions/06) → dual-mode store:
//   REDIS_URL có    → RedisLockStore (lock ephemeral — Firebase RTDB replacement,
//                     PX expiry = stale recovery doltech)
//   REDIS_URL không → InMemoryLockStore mock (log warn LỚN, không im lặng —
//                     pattern content-svc; dev/test nhanh, KHÔNG dùng cho compose)
// → listen PORT (conventions/05 — collab-svc 3007).
// KHÔNG Kafka/outbox: lock là ephemeral, không event nào phát ra — conventions/09
// là nghĩa vụ của producer (nếu sau này cần event "ai đang sửa" cho feed thì thêm).
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { collabSvcLogger } from './logger.js';
import { InMemoryLockStore } from './store/memory.js';
import { RedisLockStore } from './store/redis.js';
import type { LockStore } from './store/types.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = collabSvcLogger(env.logLevel);

  let store: LockStore;
  let readiness: () => Promise<void>;

  if (env.redisUrl) {
    store = new RedisLockStore(env.redisUrl);
    readiness = async () => {
      await store.ready(); // redis PING (conventions/02 rule 2)
    };
  } else {
    // ── Mock mode (no REDIS_URL) — log LỚN để không im lặng ──────────────────
    logger.warn('REDIS_URL trống — collab-svc chạy MOCK in-memory (lock không share được giữa process)');
    const mock = new InMemoryLockStore();
    store = mock;
    readiness = async () => {
      await mock.ready();
    };
  }

  const app = buildApp({ env, store, readiness });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    await app.close();
    await store.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: '0.0.0.0' });
  logger.info(
    { port: env.port, mode: env.redisUrl ? 'redis' : 'mock', lockTtlSeconds: env.lockTtlSeconds },
    'collab-svc listening',
  );
}

main().catch((err) => {
  // fail-fast boot (conventions/06 rule 6) — no silent fallback
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'collab-svc', msg: 'boot failed', err: err instanceof Error ? err.stack : String(err) }));
  process.exit(1);
});
