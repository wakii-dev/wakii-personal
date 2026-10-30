// rate-limit.ts — token bucket in-memory theo IP (ENRICH captain S2-T3:
// "rate-limit đơn giản (token bucket in-memory)"). Gateway đã chặn limit_req
// zone=bridge (5r/s burst 10) trên route — bucket này là LỚP 2 cho đường KHÔNG
// qua gateway: native mode (dev không docker) + schemathesis trỏ thẳng :3005.
// Mirror đúng tham số gateway để hai lớp hành xử nhất quán (đổi = đổi cả 2 nơi).
import type { FastifyReply, FastifyRequest } from 'fastify';
import { HttpError } from './http-error.js';

export const RATE_LIMIT_RPS = 5; // refill / giây
export const RATE_LIMIT_BURST = 10; // sức chứa bucket

const BUCKET_TTL_MS = 10 * 60 * 1000; // dọn bucket IP vắng — không rò bộ nhớ

interface Bucket {
  tokens: number;
  last: number; // epoch ms lần refill cuối
}

export function tokenBucketStore() {
  const buckets = new Map<string, Bucket>();
  return {
    /** true = cho qua (đã trừ 1 token); false = bucket rỗng. */
    take(key: string, now = Date.now()): boolean {
      const b = buckets.get(key);
      if (!b) {
        buckets.set(key, { tokens: RATE_LIMIT_BURST - 1, last: now });
        return true;
      }
      const refill = ((now - b.last) / 1000) * RATE_LIMIT_RPS;
      b.tokens = Math.min(RATE_LIMIT_BURST, b.tokens + refill);
      b.last = now;
      if (b.tokens < 1) return false;
      b.tokens -= 1;
      return true;
    },
    /** housekeeping — gọi định kỳ (sweeper unref trong preHandler factory) */
    sweep(now = Date.now()): void {
      for (const [k, b] of buckets) {
        if (now - b.last > BUCKET_TTL_MS) buckets.delete(k);
      }
    },
    size(): number {
      return buckets.size;
    },
  };
}

export interface RateLimiter {
  preHandler(request: FastifyRequest, reply: FastifyReply): void;
}

/** preHandler gắn vào route /exchange — sau routing, trước handler.
 *  ⚠️ PHẢI async: Fastify 5 coi hook sync non-done là callback-style chờ done
 *  (treo request vĩnh viễn — bắt được bằng inject test 5000ms timeout). */
export function rateLimitPreHandler(): RateLimiter {
  const buckets = tokenBucketStore();
  const sweeper = setInterval(() => buckets.sweep(), 60_000);
  sweeper.unref(); // không giữ process sống vì interval
  return {
    async preHandler(request, reply) {
      if (!buckets.take(request.ip || 'unknown')) {
        reply.header('retry-after', 60);
        throw new HttpError(429, 'RATE_LIMITED', 'Too many exchange attempts — auth-bridge rate guard (5 r/s).');
      }
    },
  };
}
