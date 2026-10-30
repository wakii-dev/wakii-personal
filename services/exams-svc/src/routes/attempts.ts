// attempts.ts — attempt routes (contract: contracts/openapi/exams.yaml):
//   POST /v1/attempts — T4 flow thật: create attempt (status open) cho user JWT.
//   GET /v1/attempts/:attemptId — status open|pending|partial|scored (+result
//   khi scoring worker đã ghi — partial khi còn câu AI pending, scored khi đủ).
// Submit endpoint (POST .../submit) tách sang api/submit.ts (T4) — cùng view.
// JWT-guarded (conventions/08 rule 4). Validation bằng JSON schema Fastify →
// lỗi đi qua error handler chung (conventions/04).
import type { FastifyInstance } from 'fastify';
import { requireAuth, verifyJwt } from '../auth.js';
import { FormNotFoundError } from '../attempts.repo.js';
import type { AttemptsStore, AttemptView } from '../attempts.store.js';

const UUID_PATTERN = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

const attemptIdParam = {
  type: 'object',
  required: ['attemptId'],
  properties: { attemptId: { type: 'string', pattern: UUID_PATTERN } },
};

const createBody = {
  type: 'object',
  required: ['formId'],
  properties: { formId: { type: 'string', minLength: 1 } },
};

/** Contract view (Attempt) — submit 202 + status poll DÙNG CHUNG shape này. */
export function toAttemptView(attempt: AttemptView) {
  return {
    attemptId: attempt.id,
    formId: attempt.formId,
    userId: attempt.userId,
    status: attempt.status,
    submissionId: attempt.submissionId,
    submittedAt: attempt.submittedAt,
    scoredAt: attempt.scoredAt,
    result: attempt.result,
  };
}

function notFound(requestId: string, message: string) {
  return { error: { code: 'NOT_FOUND', message, requestId, details: null } };
}

export interface AttemptRouteOpts {
  jwtSecret: string;
  repo: AttemptsStore;
  /** S3a T6/T7 — reads per-user theo cutover flags (mặc định: mọi read local). */
  readSourceFor?: (userId: string) => 'legacy' | 'new';
  /** Bridge trả view ĐÚNG contract (mapping legacy→contract là việc bridge);
   *  chỉ có khi EXAMS_LEGACY_BRIDGE_URL cấu hình. */
  legacyReader?: (attemptId: string) => Promise<AttemptView | null>;
}

export function registerAttemptRoutes(app: FastifyInstance, opts: AttemptRouteOpts): void {
  const guard = requireAuth(opts.jwtSecret);

  app.post(
    '/v1/attempts',
    { preHandler: [guard], schema: { body: createBody } },
    async (request, reply) => {
      const body = request.body as { formId: string };
      const user = verifyJwt((request.headers.authorization as string).slice(7), opts.jwtSecret);
      try {
        const attempt = await opts.repo.create(body.formId, user.sub);
        reply.status(201);
        return toAttemptView(attempt);
      } catch (err) {
        if (err instanceof FormNotFoundError) {
          reply.status(404);
          return notFound(request.id, err.message);
        }
        throw err;
      }
    },
  );

  app.get(
    '/v1/attempts/:attemptId',
    { preHandler: [guard], schema: { params: attemptIdParam } },
    async (request, reply) => {
      const { attemptId } = request.params as { attemptId: string };
      const user = verifyJwt((request.headers.authorization as string).slice(7), opts.jwtSecret);

      // Soak reads legacy-first (S3a T6 Step 2 "reads still legacy") — khi
      // user nằm trong cohort đọc 'new' (T7 vertical-wide) hoặc bridge không
      // có (dev-mode, server.ts đã warn lớn) thì đọc local.
      if (opts.readSourceFor && opts.legacyReader && opts.readSourceFor(user.sub) === 'legacy') {
        const legacy = await opts.legacyReader(attemptId);
        if (legacy) return toAttemptView(legacy);
        // legacy không có attempt này (sinh sau khi legacy ngừng nhận writes?)
        // → rơi xuống local, không 404 vội (zero-diff cửa sổ chuyển tiếp).
      }

      const attempt = await opts.repo.get(attemptId);
      if (!attempt) {
        reply.status(404);
        return notFound(request.id, 'attempt ' + attemptId + ' không tồn tại');
      }
      return toAttemptView(attempt);
    },
  );
}
