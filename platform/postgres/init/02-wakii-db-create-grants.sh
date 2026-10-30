#!/bin/bash
# Wakii fix (Slice 0 T10 boot): service migrations issue CREATE SCHEMA IF NOT EXISTS,
# which needs CREATE ON DATABASE — the stack's 01-init.sh only grants at schema level.
# Upstream contribution candidate; safe: roles are per-service, DB single.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOS
  GRANT CREATE ON DATABASE $POSTGRES_DB TO node_svc, auth_svc;
EOS
echo "[02-wakii-db-create-grants] applied"
