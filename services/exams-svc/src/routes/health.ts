// health.ts — /healthz (liveness) + /readyz (readiness), conventions/02.
// Registered TWICE: naked path (compose healthcheck + CI boot-smoke — the gateway
// does NOT route this path) and the /api/exams/* mirror (rule 6 — the OpenAPI
// servers.url carries the prefix, so contract tests need the mirror). Both are auth-free.
// readyz = REAL check: forms registry loaded non-empty (no DB yet — mock service);
// when the service gains dependencies, probe them for real there (conventions/02 rule 2).
import type { FastifyInstance } from 'fastify';

export interface Ready {
  /** Throw when not ready → readyz maps to a 503 DEPENDENCY_DOWN envelope. */
  check: () => Promise<void>;
}

function ok(): { status: 'ok' } {
  return { status: 'ok' };
}

export function registerHealthRoutes(app: FastifyInstance, ready: Ready): void {
  app.get('/healthz', async () => ok());

  app.get('/readyz', async (_request, reply) => {
    try {
      await ready.check();
      return ok();
    } catch (err) {
      reply.status(503);
      return {
        error: {
          code: 'DEPENDENCY_DOWN',
          message: 'not ready' + (err instanceof Error ? ': ' + err.message : ''),
          requestId: null,
          details: null,
        },
      };
    }
  });
}
