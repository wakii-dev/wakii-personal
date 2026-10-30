-- 0001_pdf_jobs — bảng domain pdf render (contracts/db/pdf-svc-schema.sql là canonical
-- DDL — file này mirror 1:1). Chạy lúc boot bởi src/db/migrate.ts (pattern node-svc:
-- SQL file đánh số, tracking trong pdf.migrations_history, role pdf_svc sở hữu).
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS pdf;
--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_pdf_jobs_status ON pdf.jobs (status);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_pdf_jobs_created_at ON pdf.jobs (created_at DESC NULLS LAST);
