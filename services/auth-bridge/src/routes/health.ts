// health.ts — /healthz (liveness) + /readyz (readiness = SELECT 1 thật —
// conventions/02 rule 2, KHÔNG hardcode 200). Đăng ký 2 lần: naked path
// (compose healthcheck + CI boot-smoke) và mirror /api/auth/* (conventions/02
// rule 6 — qua gateway mirror rơi vào auth-svc, mirror này phục vụ schemathesis
// chạy thẳng :3005; bridge KHÔNG bị gateway route cho health path nào).
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

function healthBody(): { status: 'ok' } {
  return { status: 'ok' };
}

function notReady(): { error: { code: string; message: string; requestId: string | null; details: null } } {
  return {
    error: {
      code: 'DEPENDENCY_DOWN',
      message: 'database not ready',
      requestId: null,
      details: null,
    },
  };
}

export function registerHealthRoutes(app: FastifyInstance, db: NodePgDatabase): void {
  app.get('/healthz', async () => healthBody());

  app.get(
    '/readyz',
    async (_request, reply) => {
      try {
        await db.execute(sql`select 1`);
        return healthBody();
      } catch {
        reply.status(503);
        return notReady();
      }
    },
  );
}
