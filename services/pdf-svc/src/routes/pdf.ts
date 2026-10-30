// pdf.ts — domain pdf render routes (contract: contracts/openapi/pdf-svc.yaml):
//   POST /pdf/v1/jobs              — enqueue → 202 {id, status:"queued", ...}
//   GET  /pdf/v1/jobs/:id          — status job (objectKey/renderMs/finishedAt khi done)
//   GET  /pdf/v1/jobs/:id/download — presigned URL GIẢ cho object_key (MinIO wiring
//     lands sau: URL dùng host placeholder + HMAC dev-only, KHÔNG fetch được).
// Cả 3 route JWT-guarded (conventions/08 rule 4). Validation bằng JSON schema
// Fastify → lỗi đi qua error handler chung (conventions/04).
import { createHmac } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import type { PdfJobRecord, PdfJobsRepo } from '../repo.js';
import { startRender } from '../render.js';

const DOWNLOAD_TTL_SEC = 300;
const UUID_PATTERN = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

/** Presigned URL giả — deterministic theo objectKey (cùng key → cùng URL, test-stable).
 *  MinIO thật sẽ thay bằng S3 presign (sigv4) — giữ nguyên shape response. */
export function fakePresignedUrl(objectKey: string): { url: string; expiresIn: number } {
  const signature = createHmac('sha256', 'pdf-svc-fake-dev-only').update(objectKey).digest('hex').slice(0, 32);
  return {
    url: `http://minio:9000/pdf-objects/${objectKey}?X-Expires=${DOWNLOAD_TTL_SEC}&X-Signature=${signature}`,
    expiresIn: DOWNLOAD_TTL_SEC,
  };
}

/** View trả qua API — hiện tại full record (payload echo cho client debug). */
function toView(job: PdfJobRecord) {
  return {
    id: job.id,
    kind: job.kind,
    status: job.status,
    payload: job.payload,
    objectKey: job.objectKey,
    renderMs: job.renderMs,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
  };
}

const jobIdParam = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', format: 'uuid' } },
};

function notFound(requestId: string) {
  return { error: { code: 'NOT_FOUND', message: 'job không tồn tại', requestId, details: null } };
}

export function registerPdfRoutes(
  app: FastifyInstance,
  opts: { jwtSecret: string; repo: PdfJobsRepo; renderDelayMs?: number; log?: { error(obj: unknown, msg: string): void } },
): void {
  const guard = requireAuth(opts.jwtSecret);

  app.post(
    '/pdf/v1/jobs',
    {
      preHandler: [guard],
      schema: {
        body: {
          type: 'object',
          required: ['kind', 'payload'],
          properties: {
            kind: { type: 'string', minLength: 1, maxLength: 50 },
            payload: { type: 'object' },
          },
        },
      },
    },
    async (request, reply) => {
      const body = request.body as { kind: string; payload: Record<string, unknown> };
      const job = await opts.repo.enqueue(body.kind, body.payload);
      // 202 contract: nhận việc NGAY, kết quả đọc qua handle GET /pdf/v1/jobs/:id.
      // Render settle sau response — job trả về luôn ở 'queued'.
      startRender(opts.repo, job, { delayMs: opts.renderDelayMs, log: opts.log });
      reply.status(202);
      return toView(job);
    },
  );

  app.get(
    '/pdf/v1/jobs/:id',
    { preHandler: [guard], schema: { params: jobIdParam } },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const job = await opts.repo.get(id);
      if (!job) {
        reply.status(404);
        return notFound(request.id);
      }
      return toView(job);
    },
  );

  app.get(
    '/pdf/v1/jobs/:id/download',
    { preHandler: [guard], schema: { params: jobIdParam } },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const job = await opts.repo.get(id);
      if (!job) {
        reply.status(404);
        return notFound(request.id);
      }
      if (job.status !== 'done' || !job.objectKey) {
        reply.status(409);
        return {
          error: {
            code: job.status === 'failed' ? 'RENDER_FAILED' : 'JOB_NOT_READY',
            message: job.status === 'failed' ? 'job render thất bại — không có object' : 'job chưa render xong — thử lại sau',
            requestId: request.id,
            details: { status: job.status },
          },
        };
      }
      return { objectKey: job.objectKey, ...fakePresignedUrl(job.objectKey) };
    },
  );
}
