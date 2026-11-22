-- 002_dual_write.sql — S3a-T6: dual-write + reconciliation infra (master plan
-- §16 T6). Node-internal infra — KHÔNG nằm canonical contracts/db/exams-schema.sql
-- (mirror pattern exams.outbox của 001; schema-diff test chỉ diff 001 ↔ canonical).
--   exams.legacy_mirror_log — mirror consumer `exams-legacy-mirror` ghi 1
--     row/attempt SAU khi POST legacy bridge thành công (ON CONFLICT DO NOTHING —
--     idempotent theo attempt, at-least-once không double-log).
--   exams.reconciliation_results — 1 row/lượt nightly exams-diff.ts; status
--     ok|drift|skipped|error. Exit gate T7 Step 4 đọc 2 tuần zero-diff từ bảng này.
-- Mỗi statement 1 block marker "statement-breakpoint" (drizzle-kit format).

CREATE TABLE IF NOT EXISTS exams.legacy_mirror_log (
    attempt_id    uuid PRIMARY KEY,
    submission_id uuid NOT NULL,
    mirrored_at   timestamptz NOT NULL DEFAULT now(),
    status        varchar(20) NOT NULL DEFAULT 'mirrored',
    last_error    text
);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.reconciliation_results (
    id              uuid PRIMARY KEY,
    ran_at          timestamptz NOT NULL DEFAULT now(),
    status          varchar(12) NOT NULL,
    attempts_new    bigint,
    attempts_legacy bigint,
    results_new     bigint,
    results_legacy  bigint,
    sampled_diffs   jsonb NOT NULL DEFAULT '[]'::jsonb,
    details         jsonb NOT NULL DEFAULT '{}'::jsonb
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_reconciliation_ran_at ON exams.reconciliation_results (ran_at DESC);
