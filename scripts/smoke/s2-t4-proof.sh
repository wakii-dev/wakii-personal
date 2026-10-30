#!/usr/bin/env bash
# s2-t4-proof.sh — proof S2-T4 (master plan §15 Slice 2 Task 4, Step 3):
#   legacy v2 login + NEW v1 cookie login CẢ HAI xanh trên CÙNG account
#   (firebase_uid join trên auth.users) — chạy QUA gateway :8080 trên stack compose.
# Cách chạy: docker compose -p <proj> --env-file platform/.env up -d --build xong →
#   S2T4_PROJECT=<proj> bash scripts/smoke/s2-t4-proof.sh
# Output: ma trận + summary — exit 0 khi TẤT CẢ ĐẠT (paste vào runbook S2-T4).
set -uo pipefail

GW="${GW:-http://localhost:8080}"
PROJ="${S2T4_PROJECT:-wakii}"
PASS=0; FAIL=0
say() { printf '\n\033[1;36m== %s ==\033[0m\n' "$*"; }
ok()  { printf '\033[1;32m  [OK]\033[0m %s\n' "$*"; PASS=$((PASS+1)); }
bad() { printf '\033[1;31m[FAIL]\033[0m %s\n' "$*"; FAIL=$((FAIL+1)); }
expect() { # expect <desc> <want> <got>
  if [ "$2" = "$3" ]; then ok "$1 (got $3)"; else bad "$1 — want $2, got $3"; fi
}

DB() { docker compose -p "$PROJ" --env-file platform/.env -f platform/docker-compose.yml exec -T postgres psql -U boilerplate -d boilerplate -tAc "$1"; }

say "0. Gateway + auth-svc ready"
READY=$(curl -s --max-time 5 "$GW/api/auth/readyz" | grep -c '"status":"ok"' || true)
expect "readyz qua gateway" 1 "$READY"

say "1. firebase_uid join — backfill theo email cho alice (mệnh đề backfill của import-firebase.ts)"
# Production path = services/auth-svc/scripts/import-firebase.ts (rehearsal #1 PASS —
# runbook s2-auth-rehearsal). Image không bundle scripts/ (rootDir=src) nên proof này
# chạy ĐÚNG mệnh đề backfill của script qua psql: email match + firebase_uid IS NULL,
# KHÔNG đụng password_hash (placeholder không đè hash sẵn có — như script).
JOINED=$(DB "UPDATE auth.users SET firebase_uid='aliceProofUid001' WHERE email='alice@demo.local' AND firebase_uid IS NULL RETURNING email")
ROW=$(DB "SELECT email || ' | firebase_uid=' || COALESCE(firebase_uid,'NULL') || ' | hash=' || substring(password_hash,1,9) FROM auth.users WHERE email='alice@demo.local'")
echo "  DB row: $ROW"
echo "$ROW" | grep -q "firebase_uid=aliceProofUid001" && ok "firebase_uid GẮN lên row alice" || bad "firebase_uid chưa gắn ($ROW)"
echo "$ROW" | grep -q 'hash=\$argon2' && ok "argon2 hash GIỮ NGUYÊN (legacy v2 không vỡ)" || bad "hash bị đè? ($ROW)"

say "2. LEGACY v2 login — POST /api/auth/login (iss=auth-mock) — flow cũ KHÔNG ĐỘNG"
V2=$(curl -s -o /tmp/s2t4-v2.json -w '%{http_code}' -X POST "$GW/api/auth/login" -H 'Content-Type: application/json' -d '{"email":"alice@demo.local","password":"demo-password"}')
expect "v2 login HTTP" 200 "$V2"
grep -q '"accessToken"' /tmp/s2t4-v2.json && ok "v2 response AuthSession (accessToken có mặt)" || bad "v2 response thiếu token"
python3 -c "import json,base64;print(json.load(open('/tmp/s2t4-v2.json'))['accessToken'].split('.')[1])" 2>/dev/null | base64 -d 2>/dev/null | grep -q 'auth-mock' && ok "v2 claims iss=auth-mock (pinned)" || bad "v2 iss sai"

say "3. NEW v1 login — POST /api/auth/v1/login (iss=wakii-auth) + Set-Cookie wakii_rt"
V1=$(curl -s -o /tmp/s2t4-v1.json -w '%{http_code}' -c /tmp/s2t4-jar.txt -X POST "$GW/api/auth/v1/login" -H 'Content-Type: application/json' -d '{"email":"alice@demo.local","password":"demo-password"}')
expect "v1 login HTTP" 200 "$V1"
SETCOOKIE=$(grep -i 'wakii_rt' /tmp/s2t4-jar.txt | head -1 | awk '{print $7}')
[ -n "$SETCOOKIE" ] && ok "cookie wakii_rt NHẬN về (httpOnly jar)" || bad "không nhận cookie wakii_rt"
grep -qi '#HttpOnly' /tmp/s2t4-jar.txt && ok "cookie đánh dấu HttpOnly trong jar" || bad "cookie không HttpOnly"
python3 -c "import json,base64;print(json.load(open('/tmp/s2t4-v1.json'))['accessToken'].split('.')[1])" 2>/dev/null | base64 -d 2>/dev/null | grep -q 'wakii-auth' && ok "v1 claims iss=wakii-auth" || bad "v1 iss sai"
grep -q '"refreshToken"' /tmp/s2t4-v1.json && ok "v1 body vẫn trả refreshToken (compat máy-máy — FE bỏ qua)" || bad "v1 body thiếu refreshToken"

say "4. NEW v1 refresh COOKIE-ONLY — POST /api/auth/v1/refresh, body {}, cookie jar"
V1R=$(curl -s -o /tmp/s2t4-v1r.json -w '%{http_code}' -b /tmp/s2t4-jar.txt -c /tmp/s2t4-jar.txt -X POST "$GW/api/auth/v1/refresh" -H 'Content-Type: application/json' -d '{}')
expect "v1 refresh (cookie-only) HTTP" 200 "$V1R"
grep -q '"user"' /tmp/s2t4-v1r.json && ok "refresh trả user (re-hydrate session — S2-T4 Step 2)" || bad "refresh thiếu user"

say "5. Legacy v2 surface VẪN XANH SAU KHI v1 rotate (additive, không đụng nhau)"
V2B=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$GW/api/auth/login" -H 'Content-Type: application/json' -d '{"email":"alice@demo.local","password":"demo-password"}')
expect "v2 login lần 2 (sau khi v1 rotate)" 200 "$V2B"

say "6. v1 logout cookie-only → 204 + cookie xoá"
V1L=$(curl -s -o /dev/null -w '%{http_code}' -b /tmp/s2t4-jar.txt -X POST "$GW/api/auth/v1/logout" -H 'Content-Type: application/json' -d '{}')
expect "v1 logout HTTP" 204 "$V1L"
V1R2=$(curl -s -o /dev/null -w '%{http_code}' -b /tmp/s2t4-jar.txt -X POST "$GW/api/auth/v1/refresh" -H 'Content-Type: application/json' -d '{}')
expect "refresh sau logout (session revoked)" 401 "$V1R2"

say "7. Audit trail — auth.audit_events"
AUDIT=$(DB "SELECT action || 'x' || count FROM (SELECT action, count(*) AS count FROM auth.audit_events WHERE occurred_at > now() - interval '10 minutes' GROUP BY action) t ORDER BY action")
echo "  audit (10p gần nhất): $(echo "$AUDIT" | tr '\n' ' ')"
echo "$AUDIT" | grep -q '^login' && ok "audit_events có row login" || bad "audit thiếu login"

say "SUMMARY: PASS=$PASS FAIL=$FAIL"
[ "$FAIL" = "0" ] && { echo "S2-T4 PROOF: ALL GREEN — legacy v2 + new v1 cùng account (firebase_uid join)"; exit 0; }
echo "S2-T4 PROOF: CÓ FAIL — xem log trên"; exit 1
