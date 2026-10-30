// app.ts — Fastify assembly: dev-profile CORS (conventions/07), shared error
// envelope (conventions/04), JSON logs (conventions/03), health naked + mirror
// (conventions/02 rule 6), exams domain under /api/exams (contract-first theo
// contracts/openapi/exams.yaml). Dependencies inject qua opts → unit tests không
// cần DB/network: store (AttemptsStore — pg hoặc mock) + FormCache + readiness.
import Fastify, { type FastifyBaseLogger, type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { Env } from './env.js';
import { examsSvcLogger } from './logger.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerFormRoutes } from './routes/forms.js';
import { registerAttemptRoutes } from './routes/attempts.js';
import { registerSubmitRoute } from './api/submit.js';
import type { AttemptsStore } from './attempts.store.js';
import type { FormCache } from './forms.cache.js';

export interface AppDeps {
  env: Env;
  repo: AttemptsStore;
  forms: FormCache;
  /** readyz probe (conventions/02 rule 2 — REAL dependency check):
   *  DB mode = postgres ping + attempts seeded; mock mode = store đã seed. */
  readiness: () => Promise<void>;
  /** S3a T6/T7 sync surface (flags per-user read source + legacy bridge reader)
   *  — inject từ server.ts; undefined = mọi read local (mock mode/tests). */
  sync?: {
    readSourceFor?: (userId: string) => 'legacy' | 'new';
    legacyReader?: (attemptId: string) => Promise<import('./attempts.store.js').AttemptView | null>;
  };
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { env, repo, forms } = deps;
  const logger = examsSvcLogger(env.logLevel);

  const app = Fastify({
    // pino ≥9.14 Logger type ≠ FastifyBaseLogger (msgPrefix) — cast the interface only;
    // the instance keeps the pino shape of conventions/03 (node-svc pattern).
    loggerInstance: logger as unknown as FastifyBaseLogger,
    genReqId: (req) => {
      // X-Request-Id from the gateway (conventions/03) — cross gateway→service tracing
      const header = req.headers['x-request-id'];
      return typeof header === 'string' && header.length > 0 ? header : crypto.randomUUID();
    },
    bodyLimit: 64 * 1024,
  });

  // CORS dev-profile — conventions/07: origins from CORS_DEV_ORIGIN (comma-separated);
  // empty (compose/prod) → origin:false = NO ACAO emitted (deny-by-default).
  const devOrigins = env.corsDevOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  void app.register(cors, {
    origin: devOrigins.length > 0 ? devOrigins : false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
  });

  // Shared error envelope (conventions/04) — maps every error, including FST_ERR_*.
  app.setErrorHandler((err: FastifyError, request, reply) => {
    const isValidation = Array.isArray(err.validation);
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : isValidation ? 400 : 500;
    request.log[status >= 500 ? 'error' : 'warn']({ err: err.message }, 'request failed');
    reply.status(status).send({
      error: {
        code: isValidation
          ? 'VALIDATION_ERROR'
          : (err.code ?? (status === 401 ? 'UNAUTHORIZED' : status === 404 ? 'NOT_FOUND' : 'INTERNAL')),
        message: status >= 500 ? 'Internal error' : err.message,
        requestId: request.id,
        details: status >= 500 ? null : (err.validation ?? null),
      },
    });
  });

  // 404 outside routes — same envelope (NOT_FOUND).
  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      error: { code: 'NOT_FOUND', message: 'Route ' + request.method + ' ' + request.url + ' does not exist', requestId: request.id, details: null },
    });
  });

  // Health: naked (compose healthcheck + boot-smoke) + mirror /api/exams/*.
  registerHealthRoutes(app, { check: deps.readiness });
  app.register(
    async (scope) => {
      registerHealthRoutes(scope, { check: deps.readiness });
    },
    { prefix: '/api/exams' },
  );

  // Exams domain under /api/exams — contract-first per contracts/openapi/exams.yaml.
  app.register(
    async (scope) => {
      registerFormRoutes(scope, { jwtSecret: env.jwtSecret, forms });
      registerSubmitRoute(scope, { jwtSecret: env.jwtSecret, repo });
      registerAttemptRoutes(scope, {
        jwtSecret: env.jwtSecret,
        repo,
        readSourceFor: deps.sync?.readSourceFor,
        legacyReader: deps.sync?.legacyReader,
      });
    },
    { prefix: '/api/exams' },
  );

  return app;
}
