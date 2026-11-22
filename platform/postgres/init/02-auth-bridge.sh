#!/bin/bash
# ============================================================================
# Postgres init — auth_bridge role (Slice 2 Task 3, master plan §15 T3).
# Bridge là service transition (REMOVED at S6): KHÔNG schema riêng — chỉ DML
# trên schema `auth` thuộc auth_svc. Quyền cấp qua DEFAULT PRIVILEGES của
# auth_svc vì BẢNG auth do migration auth-svc tạo LÚC BOOT (sau init) — grant
# trực tiếp tại đây sẽ miss relation (auth.users chưa tồn tại ở bước init).
# set (users/sessions/roles/audit_events + sequence bigserial của audit).
# ⚠️ Volume cũ đã init trước khi có file này → role auth_bridge chưa tồn tại →
# auth-bridge không boot được. Một lần duy nhất: `docker compose down -v` rồi
# up lại (gotcha CLAUDE.md — precedent role auth_svc của auth-real SF-5), hoặc
# chạy tay khối SQL dưới đây bằng psql trên volume đang sống.
# ============================================================================
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
-- Idempotent: role có thể đã tồn tại (volume init lại không bị văng)
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_bridge') THEN
    CREATE ROLE auth_bridge LOGIN PASSWORD '${AUTH_BRIDGE_DB_PASSWORD}';
  END IF;
END
\$\$;

-- DML trên schema auth (schema vẫn do auth_svc tạo/sở hữu — 01-init.sh)
GRANT USAGE ON SCHEMA auth TO auth_bridge;
ALTER DEFAULT PRIVILEGES FOR ROLE auth_svc IN SCHEMA auth
  GRANT SELECT, INSERT, UPDATE ON TABLES TO auth_bridge;
ALTER DEFAULT PRIVILEGES FOR ROLE auth_svc IN SCHEMA auth
  GRANT USAGE ON SEQUENCES TO auth_bridge;

-- Bảng ĐÃ tồn tại (volume cũ migrate rồi) — grant bổ sung idempotent cho chắc
-- (default privileges chỉ áp dụng bảng TẠO SAU statement này)
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA auth TO auth_bridge;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA auth TO auth_bridge;

EOSQL

echo "[init] auth_bridge role + grants OK"
