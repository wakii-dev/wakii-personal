// attempts.ts — attempt status route (contract: contracts/openapi/exams.yaml):
//   GET /v1/attempts/:attemptId — status open|pending|partial|scored (+result
//   khi scoring worker đã ghi — partial khi còn câu AI pending, scored khi đủ).
// Submit endpoint (POST .../submit) tách sang api/submit.ts (T4) — cùng view.
// JWT-guarded (conventions/08 rule 4). Validation bằng JSON schema Fastify →
// lỗi đi qua error handler chung (conventions/04).
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import type { AttemptsStore, AttemptView } from '../attempts.store.js';

const UUID_PATTERN = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

const attemptIdParam = {
  type: 'object',
  required: ['attemptId'],
  properties: { attemptId: { type: 'string', pattern: UUID_PATTERN } },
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
}

export function registerAttemptRoutes(app: FastifyInstance, opts: AttemptRouteOpts): void {
  const guard = requireAuth(opts.jwtSecret);

  app.get(
    '/v1/attempts/:attemptId',
    { preHandler: [guard], schema: { params: attemptIdParam } },
    async (request, reply) => {
      const { attemptId } = request.params as { attemptId: string };
      const attempt = await opts.repo.get(attemptId);
      if (!attempt) {
        reply.status(404);
        return notFound(request.id, 'attempt ' + attemptId + ' không tồn tại');
      }
      return toAttemptView(attempt);
    },
  );
}
