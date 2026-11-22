#!/bin/bash
# ============================================================================
# Postgres init — lms_svc role + schema `lms` (ticket HOI-99 — LMS core:
# course/class/assignment/memories port 1:1 domain doltech). Pattern
# 02-content-svc.sh: service sinh sau 01-init có script riêng — chạy TỰ ĐỘNG
# trên volume MỚI (docker-entrypoint-initdb.d alphabetical) và chạy TAY trên
# volume ĐANG SỐNG (psql trong container postgres — auth-bridge lesson S2-T3):
#   cd platform && docker compose --env-file .env exec -T postgres \
#     bash /docker-entrypoint-initdb.d/02-lms-svc.sh < /dev/null
# Idempotent: role/schema đã tồn tại → bỏ qua, không lỗi.
# ============================================================================
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
-- Schema lms — schema-level CREATE cho lms_svc (migration lms-svc chạy lúc
-- boot: courses/classes/assignments/memories + migrations_history).
-- (KHÔNG dùng backtick trong heredoc — bash command-substitute.)
CREATE SCHEMA IF NOT EXISTS lms;

-- Idempotent: role có thể đã tồn tại (volume init lại không bị văng)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lms_svc') THEN
    CREATE ROLE lms_svc LOGIN PASSWORD '${LMS_SVC_DB_PASSWORD}';
  END IF;
END
\$\$;

GRANT USAGE, CREATE ON SCHEMA lms TO lms_svc;
ALTER ROLE lms_svc SET search_path = lms;
EOSQL

echo "[init] lms_svc role + schema lms ready (ticket HOI-99)"
