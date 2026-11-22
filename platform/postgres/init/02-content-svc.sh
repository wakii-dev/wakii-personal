#!/bin/bash
# ============================================================================
# Postgres init — content_svc role + schema `content` (content port SMITH BE —
# Wakii port của doltech Page Management CMS model). Pattern 02-exams-svc.sh /
# 02-pdf-svc.sh: service sinh sau 01-init có script riêng — chạy TỰ ĐỘNG trên
# volume MỚI (docker-entrypoint-initdb.d alphabetical) và chạy TAY trên volume
# ĐANG SỐNG (psql trong container postgres — auth-bridge lesson S2-T3):
#   cd platform && docker compose --env-file .env exec -T postgres \
#     bash /docker-entrypoint-initdb.d/02-content-svc.sh < /dev/null
# Idempotent: role/schema đã tồn tại → bỏ qua, không lỗi.
# ============================================================================
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
-- Schema content — schema-level CREATE cho content_svc (migration content-svc
-- chạy lúc boot: pages/blog_posts/dictionary_entries + migrations_history).
-- (KHÔNG dùng backtick trong heredoc — bash command-substitute.)
CREATE SCHEMA IF NOT EXISTS content;

-- Idempotent: role có thể đã tồn tại (volume init lại không bị văng)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_svc') THEN
    CREATE ROLE content_svc LOGIN PASSWORD '${CONTENT_SVC_DB_PASSWORD}';
  END IF;
END
\$\$;

GRANT USAGE, CREATE ON SCHEMA content TO content_svc;
ALTER ROLE content_svc SET search_path = content;
EOSQL

echo "[init] content_svc role + schema content ready (content port)"
