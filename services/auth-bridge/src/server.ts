// server.ts — boot entry (mirror auth-svc): env fail-fast → DB → listen PORT.
// KHÔNG migration, KHÔNG seed — schema `auth` thuộc auth-svc (bridge chỉ
// SELECT/INSERT/UPDATE với role auth_bridge; readyz kiểm SELECT 1 thật, nếu
// auth-svc chưa migrate xong thì readyz 503 và compose health-gate giữ bridge
// ngoài traffic).
import { buildApp } from './app.js';
import { closeDb, createDb } from './db/client.js';
import { DrizzleExchangeStore } from './store.drizzle.js';
import { loadEnv } from './env.js';
import { createFirebaseVerifier } from './firebase-verify.js';
import { authBridgeLogger } from './logger.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = authBridgeLogger(env.logLevel);

  const { pool, db } = createDb(env.databaseUrl);
  const store = new DrizzleExchangeStore(db);
  const verifier = createFirebaseVerifier(env.firebaseProjectId, env.firebaseJwksUrl);
  if (env.firebaseProjectId) {
    logger.info(
      { firebaseIssuer: `https://securetoken.google.com/${env.firebaseProjectId}`, jwksUrl: env.firebaseJwksUrl },
      'firebase verifier initialised (strict iss/aud)',
    );
  } else {
    // DEV mode — CHỜ-BẠN #2 (goal-state): project thật set FIREBASE_PROJECT_ID ở cutover
    logger.warn(
      { jwksUrl: env.firebaseJwksUrl },
      'FIREBASE_PROJECT_ID unset — DEV mode: firebase tokens verified by SIGNATURE ONLY (iss/aud match off until cutover Task 5)',
    );
  }

  const app = buildApp({ env, db, store, verifier, jwtSecret: env.jwtSecret });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    await app.close();
    await closeDb({ pool, db });
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: '0.0.0.0' });
  logger.info({ port: env.port }, 'auth-bridge listening');
}

main().catch((err) => {
  // fail-fast boot (conventions/06 rule 6) — không fallback im lặng
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'auth-bridge', msg: 'boot failed', err: err instanceof Error ? err.stack : String(err) }));
  process.exit(1);
});
