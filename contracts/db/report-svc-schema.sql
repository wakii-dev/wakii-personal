-- ============================================================================
-- CANONICAL DDL — reporting domain (schema `report_svc`)
-- Epic VU-66 T1 sở hữu. report-svc ĐỌC file này:
--   - repo.pg.ts PHẢI query đúng các cột ở đây (fact insert + rollup refresh 1 tx)
--   - platform/postgres/init/02-report-svc.sh mirror 1:1 phần table + index
-- Thay đổi file này = đồng bộ contracts/openapi/report-svc.yaml
-- (IngestAttemptRequest / DailyKpis) + init script + repo.pg.ts cùng commit.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS report_svc;

-- ----------------------------------------------------------------------------
-- fact_attempts — grain: 1 row per attempt OUTCOME event; dedupe key = event_id
-- (id = envelope id của topic `learner-behavior` — contracts/events/
-- learner-behavior-events.md: "id = UUIDv4, khóa idempotency của consumer").
-- INSERT dùng ON CONFLICT (event_id) DO NOTHING → replay không double count.
--
-- Quyết định thiết kế (đừng "sửa giúp"):
-- 1. KHÔNG FK sang schema users/tasks: schema-per-service, service độc lập
--    (pattern tasks-schema.sql note 1) — toàn vẹn ở mức ứng dụng.
-- 2. `day` = bucket UTC của occurred_at (application-derived, không generated
--    column): rollup join/query theo ngày không cần date_trunc lúc đọc, và
--    hành vi TZ được pin 1 chỗ duy nhất (utcDay() trong repo.ts).
-- 3. score numeric(5,2) NULLable + passed boolean NULLable: attempt abandoned
--    không có điểm; NULL ≠ 0 trong mọi aggregate (FILTER WHERE ... IS NOT NULL).
-- 4. status varchar + CHECK (không PG enum) — mirror enum AttemptStatus
--    trong repo.ts và IngestAttemptRequest.status trong contract.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_svc.fact_attempts (
    event_id     uuid PRIMARY KEY,
    attempt_id   uuid         NOT NULL,
    user_id      uuid         NOT NULL,
    test_id      text,
    vertical     varchar(50),
    status       varchar(20)  NOT NULL DEFAULT 'completed'
                 CHECK (status IN ('completed', 'abandoned')),
    score        numeric(5,2) CHECK (score BETWEEN 0 AND 100),
    passed       boolean,
    duration_ms  integer      CHECK (duration_ms >= 0),
    occurred_at  timestamptz  NOT NULL,
    day          date         NOT NULL,
    ingested_at  timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fact_attempts_day ON report_svc.fact_attempts (day);

-- ----------------------------------------------------------------------------
-- rollup_daily — pre-aggregated KPI row per UTC day. Maintained transactionally
-- by ingest: mỗi lần accept fact, rollup của `day` đó được RECOMPUTE từ facts
-- (aggregate truth, không increment) rồi commit chung 1 tx — crash giữa chừng
-- không để lại rollup lệch. GET /report/v1/kpis?day= đọc bảng này.
-- avgScore = score_sum/score_count · passRate = passed_count/completed_attempts
-- · avgDurationMs = duration_sum/duration_count — x nas = null ở repo layer.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_svc.rollup_daily (
    day                date PRIMARY KEY,
    attempts           integer       NOT NULL DEFAULT 0,
    unique_users       integer       NOT NULL DEFAULT 0,
    completed_attempts integer       NOT NULL DEFAULT 0,
    score_sum          numeric(12,2) NOT NULL DEFAULT 0,
    score_count        integer       NOT NULL DEFAULT 0,
    passed_count       integer       NOT NULL DEFAULT 0,
    duration_sum       bigint        NOT NULL DEFAULT 0,
    duration_count     integer       NOT NULL DEFAULT 0,
    updated_at         timestamptz   NOT NULL DEFAULT now()
);
