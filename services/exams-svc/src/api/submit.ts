// api/submit.ts — POST /v1/attempts/:attemptId/submit (§3.5 EXACTLY):
// validate idempotency key (replay cùng key → 202 CÙNG handle; khác key sau
// khi đã submit → 409 CONFLICT) → store persist final answers + đóng attempt +
// outbox `exam.submitted` trong MỘT tx → 202 + handle (submissionId), KHÔNG
// BAO GIỜ trả score (durable-accept — submit storm 10k vào Kafka, không vào
// request latency). Contract test khóa: double-submit cùng key → 1 attempt,
// 2×202, cùng handle (submit.contract.test.ts).
import type { FastifyInstance } from 'fastify';
import { requireAuth, verifyJwt } from '../auth.js';
import type { AttemptsStore } from '../attempts.store.js';
import { AttemptAlreadySubmittedError, AttemptNotFoundError } from '../attempts.repo.js';
import { toAttemptView } from '../routes/attempts.js';
import type { AnswerEntry } from '../scoring/engine.js';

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

export interface SubmitRouteOpts {
  jwtSecret: string;
  repo: AttemptsStore;
}

export function registerSubmitRoute(app: FastifyInstance, opts: SubmitRouteOpts): void {
  const guard = requireAuth(opts.jwtSecret);

  app.post(
    '/v1/attempts/:attemptId/submit',
    { preHandler: [guard], schema: { params: attemptIdParam, body: submitBody } },
    async (request, reply) => {
      const { attemptId } = request.params as { attemptId: string };
      const body = request.body as { idempotencyKey: string; answers?: AnswerEntry[] };
      const user = verifyJwt((request.headers.authorization as string).slice(7), opts.jwtSecret);
      try {
        const attempt = await opts.repo.submit(attemptId, body.idempotencyKey, body.answers ?? [], user.sub);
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
}
