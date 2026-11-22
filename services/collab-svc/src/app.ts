// app.ts — Fastify assembly: dev-profile CORS (conventions/07), shared error
// envelope (conventions/04), JSON logs (conventions/03), health naked + mirror
// (conventions/02 rule 6), lock domain under /api/collab (contract-first theo
// contracts/openapi/collab.yaml). Store inject qua opts → unit tests không cần
// redis/network (pattern content-svc).
import Fastify, { type FastifyBaseLogger, type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { Env } from './env.js';
import { collabSvcLogger } from './logger.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerLockRoutes } from './routes/locks.js';
import type { LockStore } from './store/types.js';

export interface AppDeps {
  env: Env;
  store: LockStore;
  /** readyz probe (conventions/02 rule 2 — REAL dependency check):
   *  redis mode = PING; mock mode = no-op. */
  readiness: () => Promise<void>;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { env, store } = deps;
  const logger = collabSvcLogger(env.logLevel);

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
    methods: ['GET', 'PUT', 'DELETE'],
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

  // Health: naked (compose healthcheck + boot-smoke) + mirror /api/collab/*.
  registerHealthRoutes(app, { check: deps.readiness });
  app.register(
    async (scope) => {
      registerHealthRoutes(scope, { check: deps.readiness });
    },
    { prefix: '/api/collab' },
  );

  // Lock domain under /api/collab — contract-first per contracts/openapi/collab.yaml.
  app.register(
    async (scope) => {
      registerLockRoutes(scope, { jwtSecret: env.jwtSecret, store, ttlMs: env.lockTtlSeconds * 1000 });
    },
    { prefix: '/api/collab' },
  );

  return app;
}
