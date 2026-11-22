// app.ts — Fastify assembly (mirror auth-svc app.ts): CORS dev-profile
// (conventions/07), error envelope chung (conventions/04), JSON log shape
// (conventions/03), health naked + mirror (conventions/02 rule 6), exchange
// dưới prefix /api/auth/v1 (gateway `location = /api/auth/v1/exchange` →
// pass-through KHÔNG rewrite — route nhận đúng path này). Dependency inject
// qua opts → unit test không cần postgres/network.
import Fastify, { type FastifyBaseLogger, type FastifyError, type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Env } from './env.js';
import { authBridgeLogger } from './logger.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerExchangeRoute } from './exchange.js';
import type { ExchangeStore } from './exchange.js';
import type { FirebaseVerifier } from './firebase-verify.js';

export interface AppDeps {
  env: Env;
  db: NodePgDatabase | null; // null = unit test không DB (health mirror vẫn đăng ký)
  store: ExchangeStore | null;
  verifier: FirebaseVerifier | null;
  jwtSecret: string;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { env, db, store, verifier, jwtSecret } = deps;
  const logger = authBridgeLogger(env.logLevel);

  const app = Fastify({
    // pino ≥9.14 Logger type ≠ FastifyBaseLogger (msgPrefix) — cast giao diện
    // log, instance vẫn là pino shape conventions/03 (improvements-log 2026-10-12).
    loggerInstance: logger as unknown as FastifyBaseLogger,
    genReqId: (req) => {
      // X-Request-Id từ gateway (conventions/03) — trace xuyên gateway → service
      const header = req.headers['x-request-id'];
      return typeof header === 'string' && header.length > 0 ? header : crypto.randomUUID();
    },
    bodyLimit: 64 * 1024,
  });

  // CORS dev-profile — conventions/07: origin từ CORS_DEV_ORIGIN (phẩy);
  // rỗng (compose/prod) → origin:false = KHÔNG emit ACAO (deny-by-default).
  const devOrigins = env.corsDevOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  void app.register(cors, {
    origin: devOrigins.length > 0 ? devOrigins : false,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
  });

  // Error envelope chung (conventions/04) — map mọi error, kể cả FST_ERR_*.
  app.setErrorHandler((err: FastifyError, request, reply) => {
    const isValidation = Array.isArray(err.validation);
    // FST_ERR_CTP_* (body JSON không parse được) = payload sai schema →
    // VALIDATION_ERROR (conventions/04 rule 1 — framework error phải map code).
    const isBadPayload = typeof err.code === 'string' && err.code.startsWith('FST_ERR_CTP');
    const status = err.statusCode && err.statusCode >= 400 ? err.statusCode : isValidation ? 400 : 500;
    request.log[status >= 500 ? 'error' : 'warn']({ err: err.message }, 'request failed');
    reply.status(status).send({
      error: {
        code: isValidation || isBadPayload
          ? 'VALIDATION_ERROR'
          : (err.code ?? (status === 401 ? 'UNAUTHORIZED' : status === 404 ? 'NOT_FOUND' : 'INTERNAL')),
        message: status >= 500 ? 'Internal error' : err.message,
        requestId: request.id,
        details: status >= 500 ? null : (err.validation ?? null),
      },
    });
  });

  // 404 ngoài route — cùng envelope (NOT_FOUND).
  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      error: { code: 'NOT_FOUND', message: `Route ${request.method} ${request.url} không tồn tại`, requestId: request.id, details: null },
    });
  });

  // Health: naked (compose healthcheck + boot-smoke) + mirror /api/auth/*
  // (conventions/02 rule 6 — schemathesis chạy thẳng :3005; gateway không route
  // mirror này sang bridge). Không-auth.
  if (db) {
    registerHealthRoutes(app, db);
    app.register(async (scope) => registerHealthRoutes(scope, db), { prefix: '/api/auth' });
  } else {
    // test build không DB: healthz luôn ok, readyz báo chưa cấu hình
    app.get('/healthz', async () => ({ status: 'ok' }));
  }

  // Exchange (§15 T3) — inject store/verifier để unit test thay bằng in-memory
  // + RS256 fixture; compose buildApp với DrizzleExchangeStore + remote JWKS.
  if (store && verifier) {
    app.register(
      async (scope) => {
        registerExchangeRoute(scope, { store, verifyFirebaseToken: verifier.verify, jwtSecret });
      },
      { prefix: '/api/auth/v1' },
    );
  }

  return app;
}
