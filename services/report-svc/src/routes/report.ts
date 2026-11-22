// report.ts — reporting domain routes (contract: contracts/openapi/report-svc.yaml):
//   POST /report/v1/ingest — idempotent attempt-fact ingest (dedupe key = eventId,
//     the learner-behavior envelope id; same key → 200 duplicate, no double count).
//   GET  /report/v1/kpis?day=YYYY-MM-DD — daily KPIs from rollup_daily (zero-shaped
//     for empty days — never 404s). Both JWT-guarded (conventions/08 rule 4).
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth.js';
import type { AttemptFactInput, ReportRepo } from '../repo.js';
import { utcDay } from '../repo.js';

const DAY_PATTERN = '^\\d{4}-\\d{2}-\\d{2}$';

export function registerReportRoutes(app: FastifyInstance, opts: { jwtSecret: string; repo: ReportRepo }): void {
  const guard = requireAuth(opts.jwtSecret);

  app.post(
    '/report/v1/ingest',
    {
      preHandler: [guard],
      schema: {
        body: {
          type: 'object',
          required: ['eventId', 'attemptId', 'userId', 'occurredAt'],
          properties: {
            eventId: { type: 'string', format: 'uuid' },
            attemptId: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            testId: { type: 'string', maxLength: 200 },
            vertical: { type: 'string', maxLength: 50 },
            status: { type: 'string', enum: ['completed', 'abandoned'], default: 'completed' },
            score: { type: 'number', minimum: 0, maximum: 100 },
            passed: { type: 'boolean' },
            durationMs: { type: 'integer', minimum: 0 },
            occurredAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    async (request, reply) => {
      const b = request.body as Record<string, unknown>;
      // belt & suspenders alongside ajv date-time — guarantees a parseable instant
      if (Number.isNaN(Date.parse(String(b.occurredAt)))) {
        reply.status(400);
        return {
          error: { code: 'VALIDATION_ERROR', message: 'occurredAt is not a valid date-time', requestId: request.id, details: null },
        };
      }
      const fact: AttemptFactInput = {
        eventId: String(b.eventId),
        attemptId: String(b.attemptId),
        userId: String(b.userId),
        testId: b.testId != null ? String(b.testId) : null,
        vertical: b.vertical != null ? String(b.vertical) : null,
        status: (b.status as AttemptFactInput['status']) ?? 'completed',
        score: b.score != null ? Number(b.score) : null,
        passed: b.passed != null ? Boolean(b.passed) : null,
        durationMs: b.durationMs != null ? Number(b.durationMs) : null,
        occurredAt: String(b.occurredAt),
      };
      const result = await opts.repo.ingest(fact);
      reply.status(result.accepted ? 201 : 200);
      return { status: result.accepted ? 'accepted' : 'duplicate', day: result.day };
    },
  );

  app.get(
    '/report/v1/kpis',
    {
      preHandler: [guard],
      schema: {
        querystring: {
          type: 'object',
          required: ['day'],
          properties: { day: { type: 'string', pattern: DAY_PATTERN } },
        },
      },
    },
    async (request, reply) => {
      const { day } = request.query as { day: string };
      // calendar-valid check ('2026-13-45' passes the pattern but is not a date)
      if (Number.isNaN(Date.parse(day + 'T00:00:00Z'))) {
        reply.status(400);
        return {
          error: { code: 'VALIDATION_ERROR', message: 'day is not a valid calendar date (YYYY-MM-DD)', requestId: request.id, details: null },
        };
      }
      return opts.repo.kpisForDay(day);
    },
  );
}
