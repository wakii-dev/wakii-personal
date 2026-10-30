// schema.ts — drizzle definition của schema `exams` (S3a-T4).
// NGUỒN SỰ THẬT cấu trúc: contracts/db/exams-schema.sql (canonical DDL,
// §12.3 L0 partitioned from day one). Bất kỳ lệch nào giữa schema này và DDL
// → schema-diff.test.ts FAIL. exams.outbox là node-internal infra (ADR-0008,
// conventions/09 rule 2) — ngoài canonical, whitelist riêng trong diff test.
// Bảng partitioned: drizzle chỉ định nghĩa bảng cha — partition là DDL thuần
// (001_exams.sql), queries luôn hit bảng cha (partition pruning theo
// started_at/recorded_at).
import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  jsonb,
  numeric,
  pgSchema,
  primaryKey,
  timestamp,
  uuid,
  varchar,
  text,
} from 'drizzle-orm/pg-core';

export const examsSchema = pgSchema('exams');

export const attempts = examsSchema.table(
  'attempts',
  {
    id: uuid('id').notNull(),
    userId: text('user_id').notNull(),
    testId: text('test_id').notNull(),
    vertical: text('vertical').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('open'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    submissionId: uuid('submission_id'),
    idempotencyKey: uuid('idempotency_key').notNull(),
  },
  (t) => [
    // PG partition rule: PK/UNIQUE trên bảng partitioned phải chứa partition key
    // — PK composite (id, started_at); global idempotency-key uniqueness nằm ở
    // bảng registry idempotency_keys (canonical DDL note #1/#2).
    primaryKey({ name: 'attempts_pk', columns: [t.id, t.startedAt] }),
    // writable lifecycle của API — 'partial'/'scored' do scoring worker ghi
    // (exam-events.md; contracts/openapi/exams.yaml AttemptStatus).
    check('status_check', sql`${t.status} IN ('open', 'pending', 'partial', 'scored')`),
    index('idx_attempts_user_id').on(t.userId),
    index('idx_attempts_status').on(t.status),
    index('idx_attempts_submitted').on(t.submittedAt.desc()),
    index('idx_attempts_idempotency').on(t.idempotencyKey),
  ],
);

export type AttemptRow = typeof attempts.$inferSelect;
export type NewAttemptRow = typeof attempts.$inferInsert;

// Registry idempotency (§3.5 — canonical DDL note #1a): 1 key = 1 submission
// TOÀN CỤC. Không partition (nhỏ, 1 row/submission — dọn theo retention attempt).
export const idempotencyKeys = examsSchema.table('idempotency_keys', {
  key: uuid('key').primaryKey(),
  attemptId: uuid('attempt_id').notNull(),
  submissionId: uuid('submission_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type IdempotencyKeyRow = typeof idempotencyKeys.$inferSelect;
export type NewIdempotencyKeyRow = typeof idempotencyKeys.$inferInsert;

export const answers = examsSchema.table(
  'answers',
  {
    attemptId: uuid('attempt_id').notNull(),
    questionUuid: text('question_uuid').notNull(),
    semantic: text('semantic').notNull(),
    payload: jsonb('payload').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_answers_attempt').on(t.attemptId, t.questionUuid)],
);

export type AnswerRow = typeof answers.$inferSelect;
export type NewAnswerRow = typeof answers.$inferInsert;

export const results = examsSchema.table('results', {
  attemptId: uuid('attempt_id').primaryKey(),
  rawScore: numeric('raw_score').notNull().default('0'),
  scaled: jsonb('scaled'),
  scoredAt: timestamp('scored_at', { withTimezone: true }).notNull().defaultNow(),
});

export type ResultRow = typeof results.$inferSelect;
export type NewResultRow = typeof results.$inferInsert;

// outbox — transactional outbox (ADR-0008, conventions/09 rule 2): mutation
// (submit / score) + INSERT outbox trong CÙNG 1 tx; relay poll publish rồi mark
// published_at. KHÔNG vào canonical DDL — node-internal infra (schema-diff.test
// whitelist riêng). id = envelope UUIDv4 do service sinh (khóa idempotency của
// consumer — exam-events.md). Purge: published cũ > 7 ngày (pattern node-svc).
export const outbox = examsSchema.table(
  'outbox',
  {
    id: uuid('id').primaryKey(),
    type: varchar('type', { length: 40 }).notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [index('idx_outbox_unpublished').on(t.createdAt).where(sql`published_at IS NULL`)],
);

export type OutboxRow = typeof outbox.$inferSelect;
export type NewOutboxRow = typeof outbox.$inferInsert;

// legacy_mirror_log — dual-write mirror log (S3a T6, node-internal infra như
// outbox — ngoài canonical DDL, migration 002_dual_write.sql). 1 row/attempt:
// mirror ĐÃ ghi legacy thành công (ON CONFLICT DO NOTHING — idempotent theo
// attempt, replay at-least-once không double-log). Reconciliation + runbook
// đối chiếu mirrors vs DLQ qua bảng này.
export const legacyMirrorLog = examsSchema.table('legacy_mirror_log', {
  attemptId: uuid('attempt_id').primaryKey(),
  submissionId: uuid('submission_id').notNull(),
  mirroredAt: timestamp('mirrored_at', { withTimezone: true }).notNull().defaultNow(),
  status: varchar('status', { length: 20 }).notNull().default('mirrored'),
  lastError: text('last_error'),
});

export type LegacyMirrorLogRow = typeof legacyMirrorLog.$inferSelect;
export type NewLegacyMirrorLogRow = typeof legacyMirrorLog.$inferInsert;

// reconciliation_results — zero-diff job nightly (S3a T6 Step 2 → exit gate
// T7 Step 4 "zero-diff 2 tuần"): mỗi lượt chạy 1 row; status ok|drift|skipped|
// error. node-internal infra (ngoài canonical) — migration 002_dual_write.sql.
export const reconciliationResults = examsSchema.table(
  'reconciliation_results',
  {
    id: uuid('id').primaryKey(),
    ranAt: timestamp('ran_at', { withTimezone: true }).notNull().defaultNow(),
    status: varchar('status', { length: 12 }).notNull(),
    attemptsNew: bigint('attempts_new', { mode: 'number' }),
    attemptsLegacy: bigint('attempts_legacy', { mode: 'number' }),
    resultsNew: bigint('results_new', { mode: 'number' }),
    resultsLegacy: bigint('results_legacy', { mode: 'number' }),
    sampledDiffs: jsonb('sampled_diffs').notNull().default(sql`'[]'::jsonb`),
    details: jsonb('details').notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [index('idx_reconciliation_ran_at').on(t.ranAt.desc())],
);

export type ReconciliationResultsRow = typeof reconciliationResults.$inferSelect;
export type NewReconciliationResultsRow = typeof reconciliationResults.$inferInsert;
