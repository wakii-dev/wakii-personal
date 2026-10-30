// attempts.ts — attempt routes (contract: contracts/openapi/exams.yaml — T3):
//   POST /v1/attempts/:attemptId/submit — durable-accept: 202 + handle (submissionId),
//     KHÔNG trả score (§3.5); replay cùng idempotencyKey → 202 cùng handle;
//     khác key sau khi đã submit → 409 CONFLICT.
//   GET  /v1/attempts/:attemptId — status open|pending|partial|scored (+result khi có).
// JWT-guarded (conventions/08 rule 4). Validation bằng JSON schema Fastify → lỗi
// đi qua error handler chung (conventions/04).
import type { FastifyInstance } from 'fastify';
import { requireAuth, verifyJwt } from '../auth.js';
import { AttemptAlreadySubmittedError, AttemptNotFoundError, type AttemptsRepo } from '../attempts.repo.js';
import type { AnswerEntry } from '../scoring.js';

const UUID_PATTERN = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

const attemptIdParam = {
  type: 'object',
  required: ['attemptId'],
  properties: { attemptId: { type: 'string', pattern: UUID_PATTERN } },
};

const submitBody = {
  type: 'object',
  required: ['idempotencyKey'],
  properties: {
    idempotencyKey: { type: 'string', pattern: UUID_PATTERN },
    answers: {
      type: 'array',
      items: {
        type: 'object',
        required: ['questionUuid', 'value'],
        properties: {
          questionUuid: { type: 'string', pattern: UUID_PATTERN },
          value: {},
        },
      },
    },
  },
};

function notFound(requestId: string, message: string) {
  return { error: { code: 'NOT_FOUND', message, requestId, details: null } };
}

function conflict(requestId: string) {
  return {
    error: {
      code: 'CONFLICT',
      message: 'attempt already closed with a different idempotency key',
      requestId,
      details: null,
    },
  };
}

export function toAttemptView(attempt: {
  id: string;
  formId: string;
  userId: string;
  status: string;
  submissionId: string | null;
  submittedAt: string | null;
  scoredAt: string | null;
  result: { rawScore: number; maxScore: number; perQuestion: unknown[] } | null;
}) {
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

export function registerAttemptRoutes(
  app: FastifyInstance,
  opts: { jwtSecret: string; repo: AttemptsRepo },
): void {
  const guard = requireAuth(opts.jwtSecret);

  app.post(
    '/v1/attempts/:attemptId/submit',
    { preHandler: [guard], schema: { params: attemptIdParam, body: submitBody } },
    async (request, reply) => {
      const { attemptId } = request.params as { attemptId: string };
      const body = request.body as { idempotencyKey: string; answers?: AnswerEntry[] };
      const user = verifyJwt((request.headers.authorization as string).slice(7), opts.jwtSecret);
      try {
        const attempt = opts.repo.submit(attemptId, body.idempotencyKey, body.answers ?? [], user.sub);
        // 202 + handle — poll GET /v1/attempts/:attemptId cho pending|partial|scored (§3.5)
        reply.status(202);
        return toAttemptView(attempt);
      } catch (err) {
        if (err instanceof AttemptAlreadySubmittedError) {
          reply.status(409);
          return conflict(request.id);
        }
        if (err instanceof AttemptNotFoundError) {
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
      const attempt = opts.repo.get(attemptId);
      if (!attempt) {
        reply.status(404);
        return notFound(request.id, 'attempt ' + attemptId + ' không tồn tại');
      }
      return toAttemptView(attempt);
    },
  );
}
