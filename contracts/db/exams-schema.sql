-- ============================================================================
-- CANONICAL DDL — schema `exams` (exams-svc, S3a-T4)
-- Nguồn sự thật cấu trúc: master plan §12.3 L0 ("Monthly partitions on
-- attempts/answers day 1 — partition pruning keeps queries on hot months") +
-- Appendix C non-negotiables ("monthly partitions on attempts/answers ... are
-- mandatory, not optional").
--
-- exams-svc migration (services/exams-svc/src/db/migrations/001_exams.sql) PHẢI
-- sinh cấu trúc KHỚP 1:1 file này (schema-diff test guard drift — pattern SF-2).
--
-- Quy mô đích (§12.3): ~100k students/year × 20 attempts × 100 answers
-- ≈ 200M rows/year — partition theo THÁNG giữ hot set ≈ current month.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS exams;

-- ----------------------------------------------------------------------------
-- attempts — 1 lần thi. PARTITION BY RANGE (started_at).
--
-- Quyết định thiết kế (đừng "sửa giúp"):
--
-- 1. IDEMPOTENCY — 2 tầng (master plan §3.5: "sends ONE request with an
--    idempotency key — double-click/retry can never double-submit"):
--    a) `exams.idempotency_keys` — registry KHÔNG partition (key uuid PRIMARY
--       KEY): 1 key = 1 submission TOÀN CỤC, DB-enforced. Submit tx: INSERT
--       claim trước — conflict + owner khác attempt → 409; owner cùng attempt →
--       replay (cùng handle, không event thứ hai). Sketch §12.3 có
--       "idempotency_key UUID UNIQUE" ngay trên attempts — KHÔNG chạy được:
--       PG bắt UNIQUE trên bảng partitioned phải chứa partition key
--       ("unique constraint on partitioned table must include all partitioning
--       columns"). Registry là cách giữ ĐÚNG bảo đảm global uniqueness.
--    b) `attempts.idempotency_key` (NOT NULL, KHÔNG unique) — traceability
--       per-row (attempt mở mang key tạm sinh khi tạo; submit GHI ĐÈ bằng key
--       của client trong cùng tx).
-- 2. `PRIMARY KEY (id, started_at)` — cùng luật PG partition: PK phải gồm
--    partition key. id UUID app-generated vẫn unique trên thực tế.
-- 3. `submission_id` — handle 202 (§3.5: "returns 202 + a result handle, not a
--    score"). Phải persist: replay cùng idempotency_key trả CÙNG handle. Cột
--    này là phần bổ sung so với sketch §12.3 — bắt buộc bởi hợp đồng OpenAPI
--    (Attempt.submissionId "stable across idempotent replays").
-- 4. `status` là varchar, không PG enum (pattern tasks-schema.sql #2):
--    open → pending → partial → scored (contracts/openapi/exams.yaml).
-- 5. Không FK chéo schema (user_id là TEXT — người dùng thuộc auth-svc/Firebase,
--    lookup qua API/event, không JOIN — pattern tasks-schema.sql #1).
-- 6. Partition đầu tiên 2026_11 theo sketch §12.3; 2026_10 thêm để partition
--    có sẵn cho tháng hiện tại khi service boot (INSERT ... DEFAULT now() vào
--    bảng partitioned KHÔNG có partition khớp = lỗi runtime). Tháng kế tiếp do
--    rolling job tạo trước (pg_partman hoặc cron tạo partition tháng+1 —
--    §12.3 L0 "pg_partman/rolling job for future months").
-- ----------------------------------------------------------------------------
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

-- Registry idempotency (không partition — nhỏ, 1 row/submission; dọn theo
-- retention attempt khi detach partition, §12.6).
CREATE TABLE IF NOT EXISTS exams.idempotency_keys (
    key           uuid PRIMARY KEY,
    attempt_id    uuid NOT NULL,
    submission_id uuid NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attempts_idempotency ON exams.attempts (idempotency_key);

CREATE TABLE IF NOT EXISTS exams.attempts_2026_10 PARTITION OF exams.attempts
    FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
CREATE TABLE IF NOT EXISTS exams.attempts_2026_11 PARTITION OF exams.attempts
    FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');

CREATE INDEX IF NOT EXISTS idx_attempts_user_id   ON exams.attempts (user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_status    ON exams.attempts (status);
CREATE INDEX IF NOT EXISTS idx_attempts_submitted ON exams.attempts (submitted_at DESC);

-- ----------------------------------------------------------------------------
-- answers — câu trả lời cuối cùng khi submit. PARTITION BY RANGE (recorded_at).
--
-- 1. Không PK (bảng partitioned): dedupe/logic nằm ở ứng dụng; truy vấn theo
--    (attempt_id, question_uuid) → index composite.
-- 2. `semantic` chụp theo question schema v1 (T1) — 10 answer-semantics;
--    `payload` JSONB chứa value đúng shape semantic đó (string | string[] |
--    statement/blank maps | audioRef).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exams.answers (
    attempt_id    uuid NOT NULL,
    question_uuid text NOT NULL,
    semantic      text NOT NULL,
    payload       jsonb NOT NULL,
    recorded_at   timestamptz NOT NULL DEFAULT now()
) PARTITION BY RANGE (recorded_at);

CREATE TABLE IF NOT EXISTS exams.answers_2026_10 PARTITION OF exams.answers
    FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');
CREATE TABLE IF NOT EXISTS exams.answers_2026_11 PARTITION OF exams.answers
    FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');

CREATE INDEX IF NOT EXISTS idx_answers_attempt ON exams.answers (attempt_id, question_uuid);

-- ----------------------------------------------------------------------------
-- results — kết quả chấm của scoring worker (ONE authoritative scorer, §3.5).
--
-- 1. PK = attempt_id (1 kết quả cuối cùng cho 1 attempt — upsert khi replay).
-- 2. `raw_score` NUMERIC — điểm thô (số câu đúng); `scaled` JSONB — TOÀN BỘ
--    document kết quả settled: transform output theo vertical (ielts-band:
--    band tổng + band từng skill + CEFR; toeic-990: L/R 5–495 + total 10–990 +
--    CEFR) + perQuestion/maxScore/aiPending — GET Attempt build từ raw_score +
--    document này. Transform là hàm thuần, golden-master test trong
--    scoring/transforms/.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exams.results (
    attempt_id uuid PRIMARY KEY,
    raw_score  numeric NOT NULL DEFAULT 0,
    scaled     jsonb,
    scored_at  timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- LƯU Ý (không phải DDL):
-- * `exams.outbox` (transactional outbox — ADR-0008, conventions/09 rule 2)
--   LÀ node-internal infra, KHÔNG nằm canonical DDL — mirror pattern
--   tasks-schema.sql (outbox của node-svc cũng ngoài canonical). Định nghĩa
--   trong services/exams-svc/src/db/schema.ts.
-- * Level-1 lifecycle (§12.3): partition quá read window → DETACH → Parquet →
--   MinIO cold bucket → drop. Job detach thuộc runbook (§16.3), không DDL.
-- ============================================================================
