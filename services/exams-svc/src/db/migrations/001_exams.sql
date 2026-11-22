-- 001_exams.sql — S3a-T4: schema `exams` partitioned from day one (§12.3 L0).
-- MIRROR 1:1 của canonical DDL contracts/db/exams-schema.sql (schema-diff test
-- guard drift — quyết định thiết kế nằm ở đó, đừng sửa một bên).
-- Thêm ngoài canonical (node-internal infra — pattern node-svc): exams.outbox
-- (transactional outbox — ADR-0008, conventions/09 rule 2).
-- Mỗi statement 1 block marker "statement-breakpoint" (drizzle-kit format) —
-- runner chạy qua drizzle execute (extended protocol: 1 execute = 1 statement).

CREATE SCHEMA IF NOT EXISTS exams;

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.attempts (
    id              uuid NOT NULL,
    user_id         text NOT NULL,
    test_id         text NOT NULL,
    vertical        text NOT NULL,
    status          varchar(20) NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'pending', 'partial', 'scored')),
    started_at      timestamptz NOT NULL DEFAULT now(),
    submitted_at    timestamptz,
    submission_id   uuid,
    idempotency_key uuid NOT NULL,
    PRIMARY KEY (id, started_at)
) PARTITION BY RANGE (started_at);

--> statement-breakpoint
-- Registry idempotency (không partition — global uniqueness DB-enforced; PG
-- cấm UNIQUE không chứa partition key trên bảng partitioned — xem canonical).
CREATE TABLE IF NOT EXISTS exams.idempotency_keys (
    key           uuid PRIMARY KEY,
    attempt_id    uuid NOT NULL,
    submission_id uuid NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_attempts_idempotency ON exams.attempts (idempotency_key);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.attempts_2026_10 PARTITION OF exams.attempts
    FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.attempts_2026_11 PARTITION OF exams.attempts
    FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');

--> statement-breakpoint
-- Tháng kế tiếp do rolling job tạo TRƯỚC khi sang tháng (pg_partman hoặc cron
-- tạo partition tháng+1 — §12.3 L0); INSERT không có partition khớp = lỗi.
CREATE INDEX IF NOT EXISTS idx_attempts_user_id ON exams.attempts (user_id);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_attempts_status ON exams.attempts (status);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_attempts_submitted ON exams.attempts (submitted_at DESC);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.answers (
    attempt_id    uuid NOT NULL,
    question_uuid text NOT NULL,
    semantic      text NOT NULL,
    payload       jsonb NOT NULL,
    recorded_at   timestamptz NOT NULL DEFAULT now()
) PARTITION BY RANGE (recorded_at);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.answers_2026_10 PARTITION OF exams.answers
    FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.answers_2026_11 PARTITION OF exams.answers
    FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_answers_attempt ON exams.answers (attempt_id, question_uuid);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS exams.results (
    attempt_id uuid PRIMARY KEY,
    raw_score  numeric NOT NULL DEFAULT 0,
    scaled     jsonb,
    scored_at  timestamptz NOT NULL DEFAULT now()
);

--> statement-breakpoint
-- Outbox (node-internal infra — KHÔNG nằm canonical exams-schema.sql, mirror
-- pattern tasks.outbox của node-svc). id = envelope UUIDv4 do service sinh
-- (khóa idempotency của consumer — exam-events.md). published_at NULL = chưa
-- publish; relay publish TRƯỚC mark (at-least-once, consumer dedupe).
CREATE TABLE IF NOT EXISTS exams.outbox (
    id           uuid PRIMARY KEY,
    type         varchar(40) NOT NULL,
    payload      jsonb NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_outbox_unpublished ON exams.outbox (created_at)
    WHERE published_at IS NULL;
