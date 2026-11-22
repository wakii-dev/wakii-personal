-- ============================================================================
-- CANONICAL DDL — pdf render domain (schema `pdf`)
-- Epic VU-67 T5 sở hữu. pdf-svc ĐỌC file này:
--   - migrations/0001_pdf_jobs.sql mirror 1:1 phần table + index (boot migration,
--     pattern node-svc — runner services/pdf-svc/src/db/migrate.ts)
--   - repo.pg.ts PHẢI query đúng các cột ở đây
-- Thay đổi file này = đồng bộ contracts/openapi/pdf-svc.yaml (PdfJob) + migration
-- SQL + repo.pg.ts cùng commit.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS pdf;

-- ----------------------------------------------------------------------------
-- jobs — 1 row per yêu cầu render PDF. Vòng đời: queued → done | failed.
-- GET /pdf/v1/jobs/:id trả đúng các cột này (camelCase view qua repo);
-- GET /pdf/v1/jobs/:id/download trả presigned URL cho object_key (GIẢ hiện tại —
-- MinIO wiring lands sau, URL giữ nguyên shape).
--
-- Quyết định thiết kế (đừng "sửa giúp"):
-- 1. KHÔNG FK sang schema tasks/users: schema-per-service, service độc lập
--    (pattern tasks-schema.sql note 1) — attemptId v.v. sống trong payload jsonb,
--    toàn vẹn ở mức ứng dụng.
-- 2. `payload` jsonb object: tham số render per-kind — pdf-svc không hiểu sâu nội
--    dung; CHECK jsonb_typeof = 'object' chặn scalar/array ở cửa DB.
-- 3. `object_key` + `render_ms` + `finished_at` NULLable: chưa done thì chưa có —
--    NULL ≠ '' trong mọi read (download 409 JOB_NOT_READY khi null).
-- 4. `status` text + CHECK (không PG enum) + DEFAULT 'queued' — mirror enum
--    PdfJobStatus trong repo.ts và PdfJob.status trong contract.
-- 5. id uuid DEFAULT gen_random_uuid(): enqueue không gửi id từ client (khác
--    tasks-schema — job là fire-and-forget, id do DB sinh).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pdf.jobs (
    id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
    kind        text         NOT NULL CHECK (length(btrim(kind)) BETWEEN 1 AND 50),
    payload     jsonb        NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    status      text         NOT NULL DEFAULT 'queued'
                 CHECK (status IN ('queued', 'done', 'failed')),
    object_key  text,
    render_ms   integer      CHECK (render_ms >= 0),
    created_at  timestamptz  NOT NULL DEFAULT now(),
    finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_pdf_jobs_status ON pdf.jobs (status);
CREATE INDEX IF NOT EXISTS idx_pdf_jobs_created_at ON pdf.jobs (created_at DESC NULLS LAST);
