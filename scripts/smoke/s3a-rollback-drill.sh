#!/usr/bin/env bash
# ============================================================================
# s3a-rollback-drill.sh — rollback drill S3a-T7 (docs/runbooks/s3a-cutover.md §4)
# trên STACK COMPOSE CHÍNH (project `wakii` :8080 — KHÔNG isolated project).
#
# Rehearse được local KHÔNG cần legacy thật (stub bridge: scripts/dev/stub-legacy-bridge.mjs):
#   mỗi pass:
#     APPLY-ON   flag ON (dual-write + bridge URL) → recreate exams-svc → healthy
#     VERIFY-ON  submit attempt → assert mirror ĐẾN stub (counts + legacy_mirror_log)
#     APPLY-OFF  flag OFF (default-off) → recreate exams-svc → healthy
#     VERIFY-OFF submit attempt → assert KHÔNG mirror mới + KHÔNG DLQ
#                mirror-fail + reads quay legacy (attempt1 qua stub, attempt2 fall-through local)
#   cuối: RESTORE default-off + smoke submit xanh.
#
# Bấm giờ từng phase (APPLY/VERIFY/TOTAL per pass) — gate runbook §3: drill
# timed < 5 phút. Kết quả paste vào runbook §Drill + evidence S3a-T7.
#
# Dùng:  bash scripts/smoke/s3a-rollback-drill.sh [--passes 3] [--stub-port 3099] [--skip-build]
# Yêu cầu: platform/.env có sẵn (stack đã boot — orca.yaml run.compose);
#          KHÔNG đặt EXAMS_DUAL_WRITE*/EXAMS_READ_SOURCE trong platform/.env
#          (flags flip bằng shell env lúc bấm lệnh — cơ chế chính, pattern ISSUERS S2).
# ============================================================================
set -uo pipefail

PASSES=3
STUB_PORT=3099
SKIP_BUILD=0
while [ $# -gt 0 ]; do
  case "$1" in
    --passes) PASSES="$2"; shift 2 ;;
    --stub-port) STUB_PORT="$2"; shift 2 ;;
    --skip-build) SKIP_BUILD=1; shift ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
done

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "✗ chạy trong git repo" >&2; exit 2; }
cd "$ROOT"
ENV_FILE="platform/.env"
[ -f "$ENV_FILE" ] || { echo "✗ thiếu $ENV_FILE — boot stack trước (orca.yaml run.compose)" >&2; exit 2; }

BASE_URL="${BASE_URL:-http://localhost:8080}"
EMAIL="${EMAIL:-alice@demo.local}"
PASSWORD="${PASSWORD:-demo-password}"
FORM_ID="form-ielts-mock-001"
BRIDGE_URL="http://host.docker.internal:${STUB_PORT}"
GATE_MS=300000 # 5 phút — runbook §3 checklist "Rollback drill timed"

dc() { docker compose -f platform/docker-compose.yml --env-file "$ENV_FILE" "$@"; }
# -f tường minh: project name lấy từ `name: wakii` trong file → drill chạm ĐÚNG
# stack chính đang chạy (ops rule: KHÔNG isolated compose project — goal-state).

now_ms() { python3 -c 'import time; print(round(time.time()*1000))'; }

FAILS=0
say()  { printf '%s\n' "$*"; }
pass() { printf 'PASS %ss %s\n' "$(( ( $(now_ms) - T0 ) / 1000 ))" "$*"; }
bail() { FAILS=$((FAILS+1)); printf 'FAIL %ss %s\n' "$(( ( $(now_ms) - T0 ) / 1000 ))" "$*"; }

# ── preflight ────────────────────────────────────────────────────────────────
T0=$(now_ms)
if grep -q '^EXAMS_DUAL_WRITE\|^EXAMS_READ_SOURCE\|^EXAMS_LEGACY_BRIDGE_URL\|^EXAMS_PILOT' "$ENV_FILE"; then
  bail "preflight: $ENV_FILE chứa flag EXAMS_* — xoá để flags flip bằng shell env (cơ chế chính)"; exit 1
fi
pass "preflight: $ENV_FILE không chứa flag EXAMS_*"

for svc in gateway exams-svc auth-svc kafka postgres; do
  cid=$(dc ps -q "$svc" 2>/dev/null)
  if [ -z "$cid" ]; then bail "preflight: $svc không chạy"; exit 1; fi
  state=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}running{{end}}' "$cid" 2>/dev/null)
  case "$svc" in
    exams-svc|auth-svc) [ "$state" = "healthy" ] || { bail "preflight: $svc health=$state (cần healthy)"; exit 1; } ;;
    *) [ "$state" = "running" ] || [ "$state" = "healthy" ] || { bail "preflight: $svc state=$state"; exit 1; } ;;
  esac
done
pass "preflight: stack chính sống (gateway/exams-svc/auth-svc/kafka/postgres)"

# build image exams-svc TỪ checkout hiện tại (drill phải chạy code thật của branch)
if [ "$SKIP_BUILD" -eq 0 ]; then
  say "── build exams-svc (từ source checkout này)…"
  dc build exams-svc >/dev/null 2>&1 || { bail "build exams-svc"; exit 1; }
  pass "build exams-svc"
fi

dc up -d exams-svc >/dev/null 2>&1 || { bail "up exams-svc (default-off)"; exit 1; }

wait_healthy() { # $1 = timeout giây
  local waited=0 cid
  cid=$(dc ps -q exams-svc 2>/dev/null)
  [ -n "$cid" ] || return 1
  while [ "$waited" -lt "$1" ]; do
    [ "$(docker inspect --format '{{.State.Health.Status}}' "$cid" 2>/dev/null)" = "healthy" ] && return 0
    sleep 1; waited=$((waited+1))
  done
  return 1
}
wait_healthy 120 || { bail "exams-svc healthy sau up (default-off)"; exit 1; }
pass "exams-svc healthy default-off (cờ an toàn xác nhận)"

# ── stub bridge (host) ───────────────────────────────────────────────────────
node scripts/dev/stub-legacy-bridge.mjs "$STUB_PORT" >/tmp/s3a-stub-bridge.log 2>&1 &
STUB_PID=$!
cleanup() {
  kill "$STUB_PID" 2>/dev/null
  # restore default-off dù drill fail giữa chừng (trap EXIT — stack luôn về an toàn)
  dc up -d exams-svc >/dev/null 2>&1
}
trap cleanup EXIT
for i in $(seq 1 20); do
  curl -sf "http://localhost:${STUB_PORT}/v1/legacy/exams/counts" >/dev/null 2>&1 && break
  sleep 0.5
done
curl -sf "http://localhost:${STUB_PORT}/v1/legacy/exams/counts" >/dev/null 2>&1 \
  || { bail "stub bridge :${STUB_PORT} không sống"; exit 1; }
pass "stub legacy bridge :${STUB_PORT} sống (in-memory, restart = reset)"

# ── helpers đo đạc ───────────────────────────────────────────────────────────
PG_USER=$(grep '^POSTGRES_USER=' "$ENV_FILE" | cut -d= -f2-)
PG_DB=$(grep '^POSTGRES_DB=' "$ENV_FILE" | cut -d= -f2-)

mirror_rows() { dc exec -T postgres psql -U "$PG_USER" -d "$PG_DB" -tAc \
  "select count(*) from exams.legacy_mirror_log" 2>/dev/null | tr -d '[:space:]'; }
attempt_mirrored() { dc exec -T postgres psql -U "$PG_USER" -d "$PG_DB" -tAc \
  "select count(*) from exams.legacy_mirror_log where attempt_id='$1'" 2>/dev/null | tr -d '[:space:]'; }
dlq_mirror_failures() {
  dc exec -T kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka:9092 \
    --topic task-events.dlq --from-beginning --timeout-ms 4000 --max-messages 2000 2>/dev/null \
    | grep -c 'mirror_failed_after_retries' || true
}
stub_counts() { curl -sf "http://localhost:${STUB_PORT}/v1/legacy/exams/counts" | python3 -c 'import json,sys; print(json.load(sys.stdin)["attempts"])'; }

login_token() {
  curl -sf -X POST "$BASE_URL/api/auth/login" -H 'content-type: application/json' \
    -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}" \
    | python3 -c 'import json,sys; print(json.load(sys.stdin).get("accessToken",""))'
}
create_attempt() {
  curl -sf -X POST "$BASE_URL/api/exams/v1/attempts" \
    -H "authorization: Bearer $1" -H 'content-type: application/json' \
    -d "{\"formId\":\"${FORM_ID}\"}" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("attemptId",""))'
}
submit_attempt() {
  local key; key=$(uuidgen | tr 'A-Z' 'a-z')
  curl -sf -o /dev/null -w '%{http_code}' -X POST \
    "$BASE_URL/api/exams/v1/attempts/$1/submit" \
    -H "authorization: Bearer $2" -H 'content-type: application/json' \
    -d "{\"idempotencyKey\":\"${key}\",\"answers\":[]}"
}
get_attempt() { # $1=attemptId $2=token → body
  curl -sf "$BASE_URL/api/exams/v1/attempts/$1" -H "authorization: Bearer $2"
}

TOKEN=$(login_token)
[ -n "$TOKEN" ] || { bail "login $EMAIL qua ${BASE_URL}"; exit 1; }
pass "login OK (token iss=wakii-auth)"

# ── drill loop ───────────────────────────────────────────────────────────────
SUMMARY=""
DLQ_BASELINE=$(dlq_mirror_failures)

for p in $(seq 1 "$PASSES"); do
  say "── PASS $p/$PASSES ─────────────────────────────────────────────"

  # APPLY-ON: flag ON + bridge → recreate → healthy
  t=$(now_ms)
  EXAMS_DUAL_WRITE=true EXAMS_LEGACY_BRIDGE_URL="$BRIDGE_URL" EXAMS_READ_SOURCE=legacy \
    dc up -d exams-svc >/dev/null 2>&1 || { bail "pass$p APPLY-ON up"; continue; }
  # container mới phải THẬT SỰ mang flag (không bị .env ăn chưa — silent override)
  [ "$(dc exec -T exams-svc printenv EXAMS_DUAL_WRITE 2>/dev/null)" = "true" ] \
    || { bail "pass$p APPLY-ON: container không mang EXAMS_DUAL_WRITE=true"; continue; }
  wait_healthy 120 || { bail "pass$p APPLY-ON healthy"; continue; }
  apply_on_ms=$(( $(now_ms) - t ))
  pass "pass$p APPLY-ON ${apply_on_ms}ms (dual-write + bridge, exams-svc healthy)"

  # VERIFY-ON: submit → mirror đến stub + legacy_mirror_log (window 40s —
  # consumer rebalance sau restart có thể ~30s session-timeout)
  t=$(now_ms)
  a1=$(create_attempt "$TOKEN"); [ -n "$a1" ] || { bail "pass$p create attempt"; continue; }
  [ "$(submit_attempt "$a1" "$TOKEN")" = "202" ] || { bail "pass$p submit $a1 (cần 202)"; continue; }
  mirrored=0
  for i in $(seq 1 80); do
    [ "$(attempt_mirrored "$a1")" -ge 1 ] 2>/dev/null && [ "$(stub_counts)" -ge 1 ] && { mirrored=1; break; }
    sleep 0.5
  done
  [ "$mirrored" = "1" ] || { bail "pass$p VERIFY-ON: attempt $a1 không đến stub/mirror_log trong 20s"; continue; }
  verify_on_ms=$(( $(now_ms) - t ))
  pass "pass$p VERIFY-ON ${verify_on_ms}ms (mirror_log + stub counts có $a1)"

  # APPLY-OFF: rollback state ĐÚNG nghĩa (runbook §4 bước 1) — dual-write OFF +
  # reads về legacy, NHƯNG bridge VẪN LIVE (legacy vẫn nhận reverse-writes ≥4 tuần;
  # reads 'legacy' cần bridge để serve). Chỉ EXAMS_DUAL_WRITE về false.
  t=$(now_ms)
  EXAMS_LEGACY_BRIDGE_URL="$BRIDGE_URL" dc up -d exams-svc >/dev/null 2>&1 || { bail "pass$p APPLY-OFF up"; continue; }
  [ "$(dc exec -T exams-svc printenv EXAMS_DUAL_WRITE 2>/dev/null)" = "false" ] \
    || { bail "pass$p APPLY-OFF: container vẫn mang EXAMS_DUAL_WRITE=true"; continue; }
  wait_healthy 120 || { bail "pass$p APPLY-OFF healthy"; continue; }
  apply_off_ms=$(( $(now_ms) - t ))
  pass "pass$p APPLY-OFF ${apply_off_ms}ms (flag-off, exams-svc healthy)"

  # VERIFY-OFF: submit mới → KHÔNG mirror mới, KHÔNG DLQ mirror-fail, reads quay legacy
  t=$(now_ms)
  stub_before=$(stub_counts); rows_before=$(mirror_rows)
  a2=$(create_attempt "$TOKEN"); [ -n "$a2" ] || { bail "pass$p create attempt2"; continue; }
  [ "$(submit_attempt "$a2" "$TOKEN")" = "202" ] || { bail "pass$p submit $a2 (cần 202)"; continue; }
  sleep 6 # cửa sổ đủ rộng cho relay+consumer nếu flag còn ON (regression bắt được)
  [ "$(stub_counts)" = "$stub_before" ] || { bail "pass$p VERIFY-OFF: stub counts tăng ($stub_before→$(stub_counts)) — flag-off RỈ MIRROR"; continue; }
  [ "$(mirror_rows)" = "$rows_before" ] || { bail "pass$p VERIFY-OFF: legacy_mirror_log tăng — flag-off RỈ MIRROR"; continue; }
  [ "$(dlq_mirror_failures)" = "$DLQ_BASELINE" ] || { bail "pass$p VERIFY-OFF: DLQ có mirror_failed_after_retries mới"; continue; }
  # reads: attempt1 (stub CÓ) phải trả view legacy (status scored, view bridge
  # không có submissionId/result của stack mới)
  r1=$(get_attempt "$a1" "$TOKEN")
  echo "$r1" | python3 -c 'import json,sys; v=json.load(sys.stdin); assert v.get("attemptId")=="'"$a1"'" and v.get("status")=="scored" and "submissionId" not in v' 2>/dev/null \
    || { bail "pass$p VERIFY-OFF reads: attempt1 KHÔNG phục vụ từ legacy (stub): $r1"; continue; }
  # attempt2 (stub KHÔNG có) → fall-through local (view mới có submissionId)
  r2=$(get_attempt "$a2" "$TOKEN")
  echo "$r2" | python3 -c 'import json,sys; v=json.load(sys.stdin); assert v.get("attemptId")=="'"$a2"'" and v.get("submissionId")' 2>/dev/null \
    || { bail "pass$p VERIFY-OFF reads: attempt2 không fall-through local"; continue; }
  verify_off_ms=$(( $(now_ms) - t ))
  total_ms=$(( apply_on_ms + verify_on_ms + apply_off_ms + verify_off_ms ))
  pass "pass$p VERIFY-OFF ${verify_off_ms}ms (zero mirror · zero DLQ · reads legacy→stub + fall-through)"
  gate=$([ "$total_ms" -lt "$GATE_MS" ] && echo ĐẠT || echo RỚT)
  say "pass$p TOTAL ${total_ms}ms — gate <${GATE_MS}ms: $gate"
  SUMMARY="${SUMMARY}| pass $p | ${apply_on_ms} | ${verify_on_ms} | ${apply_off_ms} | ${verify_off_ms} | ${total_ms} | $gate |\n"
done

# ── RESTORE + regression ─────────────────────────────────────────────────────
t=$(now_ms)
dc up -d exams-svc >/dev/null 2>&1
wait_healthy 120 || bail "restore exams-svc healthy"
a3=$(create_attempt "$TOKEN")
[ -n "$a3" ] && [ "$(submit_attempt "$a3" "$TOKEN")" = "202" ] \
  && pass "restore $(($(now_ms)-t))ms — default-off + smoke submit $a3 202" \
  || bail "restore regression submit"

say ""
say "## Drill summary — paste vào runbook §Drill + evidence"
say ""
say "| Pass | APPLY-ON (ms) | VERIFY-ON (ms) | APPLY-OFF (ms) | VERIFY-OFF (ms) | TOTAL (ms) | Gate <5m |"
say "|---|---|---|---|---|---|---|"
printf '%b' "$SUMMARY"
say ""
say "Worst-case TOTAL trên các pass: $(printf '%b' "$SUMMARY" | awk -F'|' 'NF>3{gsub(/ /,"",$7); if($7+0>max)max=$7+0} END{print max+0}')ms (gate ${GATE_MS}ms)"
say "Stub bridge log: /tmp/s3a-stub-bridge.log · DLQ baseline mirror_failed_after_retries=$DLQ_BASELINE"
[ "$FAILS" -eq 0 ] && { say "SUMMARY pass (0 fail)"; exit 0; }
say "SUMMARY FAIL ($FAILS fail)"
exit 1
