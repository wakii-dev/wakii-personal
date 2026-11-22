// forms.ts — GET /v1/forms/:formId (contract: contracts/openapi/exams.yaml).
// T4: form load QUA FormCache (start-herd mitigation, Appendix C) — prewarm
// active forms lúc boot, single-flight loader (200 fetch đồng thời = 1 upstream).
// Mock data theo question schema v1 (T1). Student view strip server-only answer
// fields; mockAttemptId là affordance của mock (flow thật sẽ có POST attempts).
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import type { FormCache } from '../forms.cache.js';
import { formQuestions, toStudentQuestion } from '../forms.data.js';
import { mockAttemptId } from '../attempts.repo.js';

function notFound(requestId: string, formId: string) {
  return {
    error: { code: 'NOT_FOUND', message: 'form ' + formId + ' không tồn tại', requestId, details: null },
  };
}

export function registerFormRoutes(app: FastifyInstance, opts: { jwtSecret: string; forms: FormCache }): void {
  const guard = requireAuth(opts.jwtSecret);

  app.get(
    '/v1/forms/:formId',
    { preHandler: [guard] },
    async (request, reply) => {
      const { formId } = request.params as { formId: string };
      const form = await opts.forms.get(formId);
      if (!form) {
        reply.status(404);
        return notFound(request.id, formId);
      }
      return {
        id: form.id,
        title: form.title,
        vertical: form.vertical,
        level: form.level,
        durationSec: form.durationSec,
        questionCount: formQuestions(form).length,
        // mock affordance (T3): attempt mở sẵn cho curl/e2e — flow thật sẽ tạo attempt riêng
        mockAttemptId: mockAttemptId(form.id),
        sections: form.sections.map((s) => ({
          id: s.id,
          title: s.title,
          questions: s.questions.map(toStudentQuestion),
        })),
      };
    },
  );
}
