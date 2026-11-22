// locks.ts — /v1/locks/{resourceType}/{resourceId} (contract:
// contracts/openapi/collab.yaml). Port 1:1 luật doltech edit-locking:
//   GET    = getWhoEditResource (UI "Đang xử lý task")
//   PUT    = startTrack (acquire + heartbeat refresh; TTL 30s mặc định)
//   DELETE = endTrack (chỉ owner; idempotent)
// Identity lấy từ JWT (sub/email) — KHÔNG tin client khai báo user.
import type { FastifyInstance } from 'fastify';
import { requireAuth, verifyJwt, type AuthUser } from '../auth.js';
import type { LockStore, LockUser } from '../store/types.js';

export interface LockRouteOpts {
  jwtSecret: string;
  store: LockStore;
  ttlMs: number;
}

function toLockUser(auth: AuthUser, displayName?: string): LockUser {
  return { sub: auth.sub, email: auth.email, name: displayName?.trim() || auth.email };
}

function holderEnvelope(requestId: string, holder: { user: LockUser; endAt: string; ttlSeconds: number }) {
  return {
    error: {
      code: 'LOCKED',
      message: 'Resource đang được ' + holder.user.email + ' thao tác — thử lại sau khi lock hết hạn',
      requestId,
      details: {
        holder: {
          sub: holder.user.sub,
          email: holder.user.email,
          name: holder.user.name,
          endAt: holder.endAt,
          ttlSeconds: holder.ttlSeconds,
        },
      },
    },
  };
}

export function registerLockRoutes(app: FastifyInstance, opts: LockRouteOpts): void {
  const guard = requireAuth(opts.jwtSecret);

  app.get(
    '/v1/locks/:resourceType/:resourceId',
    { preHandler: [guard] },
    async (request) => {
      const { resourceType, resourceId } = request.params as { resourceType: string; resourceId: string };
      const lock = await opts.store.get(resourceType, resourceId);
      return {
        resourceType,
        resourceId,
        locked: lock !== null,
        user: lock?.user,
        startAt: lock?.startAt,
        endAt: lock?.endAt,
        ttlSeconds: lock?.ttlSeconds,
      };
    },
  );

  app.put(
    '/v1/locks/:resourceType/:resourceId',
    { preHandler: [guard] },
    async (request, reply) => {
      const { resourceType, resourceId } = request.params as { resourceType: string; resourceId: string };
      const body = (request.body ?? {}) as { displayName?: string };
      const auth = verifyJwt((request.headers.authorization as string).slice(7), opts.jwtSecret);
      const outcome = await opts.store.acquire(resourceType, resourceId, toLockUser(auth, body.displayName), opts.ttlMs);
      if (outcome.status === 'locked') {
        reply.status(423);
        return holderEnvelope(request.id, outcome.holder);
      }
      request.log.info(
        { resourceType, resourceId, email: auth.email, status: outcome.status },
        'lock ' + outcome.status,
      );
      return {
        resourceType,
        resourceId,
        locked: true,
        user: outcome.lock.user,
        startAt: outcome.lock.startAt,
        endAt: outcome.lock.endAt,
        ttlSeconds: outcome.lock.ttlSeconds,
      };
    },
  );

  app.delete(
    '/v1/locks/:resourceType/:resourceId',
    { preHandler: [guard] },
    async (request, reply) => {
      const { resourceType, resourceId } = request.params as { resourceType: string; resourceId: string };
      const auth = verifyJwt((request.headers.authorization as string).slice(7), opts.jwtSecret);
      const outcome = await opts.store.release(resourceType, resourceId, auth.email);
      if ('released' in outcome) return { released: outcome.released };
      reply.status(423);
      return holderEnvelope(request.id, outcome.holder);
    },
  );
}
