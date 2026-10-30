// server.ts — boot entry: env fail-fast (conventions/06) → seed mock attempts
// → build app → listen on PORT (conventions/05). exams-svc T3 là mock KHÔNG DB —
// không migration (pattern node-svc/pdf-svc thêm migrate lúc S3a có `exams` schema).
import { buildApp } from './app.js';
import { loadEnv } from './env.js';
import { examsSvcLogger } from './logger.js';
import { AttemptsRepo } from './attempts.repo.js';
import { MOCK_FORMS } from './forms.data.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = examsSvcLogger(env.logLevel);

  const repo = new AttemptsRepo({ scoringDelayMs: env.scoringDelayMs, aiDelayMs: env.aiDelayMs });
  repo.seedForForms(MOCK_FORMS);

  const app = buildApp({ env, repo });

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.port, host: '0.0.0.0' });
  logger.info({ port: env.port, forms: MOCK_FORMS.length }, 'exams-svc listening');
}

main().catch((err) => {
  // fail-fast boot (conventions/06 rule 6) — no silent fallback
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'exams-svc', msg: 'boot failed', err: err instanceof Error ? err.stack : String(err) }));
  process.exit(1);
});
