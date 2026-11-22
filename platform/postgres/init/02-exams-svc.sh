#!/bin/bash
# ============================================================================
# Postgres init — exams_svc role + schema `exams` (S3a-T4, durable-accept §3.5).
# Pattern 02-pdf-svc.sh / 02-auth-bridge.sh: service sinh sau 01-init có script
# riêng — chạy TỰ ĐỘNG trên volume MỚI (docker-entrypoint-initdb.d alphabetical)
# và chạy TAY trên volume ĐANG SỐNG (psql trong container postgres — auth-bridge
# lesson S2-T3):
#   cd platform && docker compose --env-file .env exec -T postgres \
#     bash /docker-entrypoint-initdb.d/02-exams-svc.sh < /dev/null
#   (hoặc paste khối SQL dưới vào psql superuser)
# Idempotent: role/schema đã tồn tại → bỏ qua, không lỗi.
# ============================================================================
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
-- Schema exams — schema-level CREATE cho exams_svc (migration exams-svc chạy
-- lúc boot: bảng partitioned attempts/answers + results + outbox + registry
-- idempotency_keys — canonical contracts/db/exams-schema.sql).
-- (KHÔNG dùng backtick trong heredoc — bash command-substitute.)
CREATE SCHEMA IF NOT EXISTS exams;

-- Idempotent: role có thể đã tồn tại (volume init lại không bị văng)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'exams_svc') THEN
    CREATE ROLE exams_svc LOGIN PASSWORD '${EXAMS_SVC_DB_PASSWORD}';
  END IF;
END
\$\$;

GRANT USAGE, CREATE ON SCHEMA exams TO exams_svc;
ALTER ROLE exams_svc SET search_path = exams;
EOSQL

echo "[init] exams_svc role + schema exams ready (S3a-T4)"
