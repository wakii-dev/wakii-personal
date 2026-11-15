#!/bin/bash
# Tier 3 headless cron loop — test tick/guard của bin autonomy-cron-run.sh.
# Giả lập: fixture userData tạm (storage.json + team-chat.db), shim PATH cho
# crontab/claude/team-chat (chôm vào /tmp, KHÔNG đụng crontab/claude thật).
# Chạy: bash kit/tests/autonomy-cron-run.test.sh → in PASS/FAIL từng case.
set -u
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BIN="$SCRIPT_DIR/../bin/autonomy-cron-run.sh"
T="$(mktemp -d /tmp/autonomy-cron-test.XXXXXX)"
SHIM="$T/shim"; FIX="$T/userdata"
mkdir -p "$SHIM" "$FIX/plugins-data/wakii.team-chat" "$FIX/team-chat"
LOG="$T/cron.log"; STATE="$T/empty"; LOCK="$T/lock"; CRONTAB="$T/crontab.saved"

pass=0; fail=0
ok()   { pass=$((pass+1)); echo "PASS: $1"; }
bad()  { fail=$((fail+1)); echo "FAIL: $1"; }
check() { # check <name> <expected> <actual>
  if [ "$2" = "$3" ]; then ok "$1"; else bad "$1 — expected [$2] actual [$3]"; fi
}

# ── shims ────────────────────────────────────────────────────────────────────
cat > "$SHIM/crontab" <<'EOF'
#!/bin/bash
STORE="${CRONTAB_STORE:-/tmp/autonomy-cron-test.crontab}"
case "$1" in
  -l) [ -f "$STORE" ] && cat "$STORE" || exit 1 ;;
  -)  cat > "$STORE" ;;
  *)  exit 2 ;;
esac
EOF
cat > "$SHIM/claude" <<'EOF'
#!/bin/bash
echo "claude-spawned args: $*" >> "${CLAUDE_SPY:-/tmp/autonomy-cron-test.claude-spy}"
sleep "${CLAUDE_SPY_SLEEP:-0}"
EOF
cat > "$SHIM/team-chat" <<'EOF'
#!/bin/bash
echo "team-chat: $*" >> "${TEAMCHAT_SPY:-/tmp/autonomy-cron-test.teamchat-spy}"
EOF
chmod +x "$SHIM"/*
export PATH="$SHIM:$PATH"
export CRONTAB_STORE="$T/crontab.store"
export CLAUDE_SPY="$T/claude-spy"
export TEAMCHAT_SPY="$T/teamchat-spy"

run_tick() { # run_tick → chạy tick với fixture hiện tại
  env ORCA_USER_DATA_PATH="$FIX" AUTONOMY_CRON_LOG="$LOG" AUTONOMY_CRON_STATE="$STATE" \
      AUTONOMY_CRON_LOCK="$LOCK" bash "$BIN" run
}

fixture() { # fixture <enabled:true|false> <scope:full|empty> ; reset state
  local enabled="$1" scope="$2"
  if [ "$scope" = full ]; then
    cat > "$FIX/plugins-data/wakii.team-chat/storage.json" <<EOF
{"team.chat.autonomy.orca": {"enabled": $enabled, "taskSource": {"kind": "linear", "projectId": "proj", "stateIds": ["Todo"]}, "maxConcurrent": 2}}
EOF
  else
    cat > "$FIX/plugins-data/wakii.team-chat/storage.json" <<EOF
{"team.chat.autonomy.orca": {"enabled": $enabled, "taskSource": {"kind": "linear", "projectId": "", "stateIds": []}, "maxConcurrent": 2}}
EOF
  fi
  rm -f "$STATE" "$LOCK" "$T/claude-spy" "$T/teamchat-spy"
  printf '0\n' > "$STATE"
}

fixture_db() { # fixture_db <attempt-value> — DB dev giả, 1 room orca + 1 ticket queued
  sqlite3 "$FIX/team-chat/team-chat.db" "
    CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, worktree TEXT);
    INSERT OR REPLACE INTO rooms VALUES ('orca','$T/repo');
    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY, room TEXT, identifier TEXT, status TEXT,
      attempts INTEGER DEFAULT 0, pr_url TEXT, last_error TEXT, depends_on TEXT,
      created_at INTEGER, updated_at INTEGER);
    DELETE FROM tickets;
    INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at)
      VALUES ('tk-1','orca','HOI-20','$1','$2',1,1);
  "
  mkdir -p "$T/repo"
}

count_claude() { [ -f "$T/claude-spy" ] && grep -c "claude-spawned" "$T/claude-spy" || echo 0; }
crontab_lines() { grep -c "autonomy-cron-run" "$CRONTAB_STORE" 2>/dev/null || echo 0; }

# ── Guard 1: enabled=false → off (xóa cron entry, 0 claude spawn) ────────────
fixture false full; fixture_db queued 0
printf 'x\n' > "$CRONTAB_STORE"; printf "*/7 * * * * autonomy-cron-run.sh\n" >> "$CRONTAB_STORE"
run_tick
check "enabled=false → cron entry tự xóa (còn 0 dòng)" 0 "$(crontab_lines)"
check "enabled=false → không spawn claude" 0 "$(count_claude)"

# ── Guard 2: scope rỗng → thoát 0 work, GIỮ cron ─────────────────────────────
fixture true empty; fixture_db queued 0
printf 'x\n' > "$CRONTAB_STORE"; printf "*/7 * * * * autonomy-cron-run.sh\n" >> "$CRONTAB_STORE"
run_tick
check "scope rỗng → giữ cron entry (1 dòng)" 1 "$(crontab_lines)"
check "scope rỗng → không spawn claude" 0 "$(count_claude)"

# ── Có việc: ticket queued attempts 0 → spawn 1 claude + bump attempts ───────
fixture true full; fixture_db queued 0
run_tick
check "ticket queued → spawn claude -p đúng 1 lần" 1 "$(count_claude)"
check "spawn → attempts bumped lên 1" 1 "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT attempts FROM tickets WHERE id='tk-1';")"
check "spawn không đụng status (vẫn queued cho claude tự update)" queued "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-1';")"
grep -q "KHÔNG bao giờ gh pr merge" "$LOG" 2>/dev/null && ok "prompt cấm merge" || bad "prompt thiếu cấm merge"

# ── Guard 3: attempts cap — attempts 2 → không spawn, đánh dấu blocked ───────
fixture true full; fixture_db queued 2
run_tick
check "attempts 2 → không spawn claude" 0 "$(count_claude)"
check "attempts 2 → ticket bị đánh dấu blocked" blocked "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-1';")"

# ── Guard lock: tick đang chạy → tick sau bỏ qua ─────────────────────────────
fixture true full; fixture_db queued 0
mkdir "$LOCK"  # giả tick trước còn giữ lock
run_tick
check "lock còn → không spawn claude thêm" 0 "$(count_claude)"
rmdir "$LOCK"

# ── Vòng trống: DB không ticket → idle đếm lên ────────────────────────────────
fixture true full; fixture_db done 0
printf '0\n' > "$STATE"
run_tick
check "0 ticket active → idle đếm vòng trống 1" 1 "$(cat "$STATE")"
check "idle → không spawn claude" 0 "$(count_claude)"
check "idle → giữ cron" 1 "$(crontab_lines)"  # crontab store chưa từng có entry — dùng disband case dưới để verify xóa

# ── Disband: đủ 3 vòng trống → tự xóa cron + post 🏖 ─────────────────────────
printf 'x\n' > "$CRONTAB_STORE"; printf "*/7 * * * * autonomy-cron-run.sh\n" >> "$CRONTAB_STORE"
printf '2\n' > "$STATE"
run_tick
check "emptyCount 2 + rỗng → disband xóa cron" 0 "$(crontab_lines)"
grep -q "hết việc — cron tự giải tán" "$T/teamchat-spy" 2>/dev/null && ok "disband post 🏖 vào room" || bad "disband thiếu post room"
check "disband dọn state file" 0 "$([ -f "$STATE" ] && echo 1 || echo 0)"

# ── Timeout: claude treo → kill sau cap giây ─────────────────────────────────
fixture true full; fixture_db queued 0
run_tick_with_timeout() {
  env ORCA_USER_DATA_PATH="$FIX" AUTONOMY_CRON_LOG="$LOG" AUTONOMY_CRON_STATE="$STATE" \
      AUTONOMY_CRON_LOCK="$LOCK" AUTONOMY_CRON_TIMEOUT=3 CLAUDE_SPY_SLEEP=10 bash "$BIN" run
}
t0=$(date +%s); run_tick_with_timeout; t1=$(date +%s)
ELAPSED=$((t1 - t0))
[ "$ELAPSED" -le 8 ] && ok "claude treo → timeout kill sau ~3s (elapsed ${ELAPSED}s, không treo)" || bad "timeout không kill — elapsed ${ELAPSED}s"
grep -q "vượt timeout" "$LOG" && ok "timeout log rõ" || bad "thiếu log timeout"
sqlite3 "$FIX/team-chat/team-chat.db" "SELECT attempts FROM tickets WHERE id='tk-1';" | grep -q 1 && ok "timeout tick vẫn đã bump attempts" || bad "timeout tick chưa bump attempts"

# ── HOI-41 slice 1: dependency graph — blocked tự mở khi đủ tiền nhiệm done ──
fixture true full
sqlite3 "$FIX/team-chat/team-chat.db" "
  DELETE FROM tickets;
  INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at,depends_on)
    VALUES ('tk-dep','orca','HOI-41','blocked',1,1,1,'HOI-40');
  INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at)
    VALUES ('tk-pre','orca','HOI-40','done',1,1,2);
"
run_tick
check "blocked đủ tiền nhiệm done → planning" planning "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-dep';")"
check "blocked đủ tiền nhiệm → last_error rỗng" "" "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT coalesce(last_error,'') FROM tickets WHERE id='tk-dep';")"
grep -q "mốc deps: ticket HOI-41" "$LOG" && ok "log 1 dòng mốc deps" || bad "thiếu log mốc deps"

fixture true full
sqlite3 "$FIX/team-chat/team-chat.db" "
  DELETE FROM tickets;
  INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at,depends_on)
    VALUES ('tk-dep2','orca','HOI-43','blocked',1,1,1,'HOI-40,HOI-42');
  INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at)
    VALUES ('tk-pre','orca','HOI-40','done',1,1,2);
"
run_tick
check "còn 1 tiền nhiệm chưa done → giữ blocked" blocked "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-dep2';")"

# ── HOI-41: lệnh team-chat depends set depends_on ─────────────────────────────
fixture true full; fixture_db queued 0
env ORCA_APP_DATA="$FIX" bash "$SCRIPT_DIR/../bin/team-chat" depends tk-1 "HOI-40, HOI-42," > "$T/depends.out" 2>&1
check "team-chat depends → depends_on set (parse sạch)" "HOI-40,HOI-42" "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT depends_on FROM tickets WHERE id='tk-1';")"
env ORCA_APP_DATA="$FIX" bash "$SCRIPT_DIR/../bin/team-chat" depends tk-sai HOI-40 > "$T/depends2.out" 2>&1
check "depends ticket không tồn tại → exit 2" 2 "$?"

# ── HOI-37 slice 1: lane timeout cứng — building > 60' → blocked + attempts+1 ──
NOW_TS=$(date +%s)
fixture true full
sqlite3 "$FIX/team-chat/team-chat.db" "
  DELETE FROM tickets;
  INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at)
    VALUES ('tk-stale','orca','HOI-37','building',1,1,$((NOW_TS - 3700)));
"
run_tick
check "building 61' → blocked" blocked "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-stale';")"
check "building 61' → last_error lane timeout" "lane timeout 60m (building)" "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT last_error FROM tickets WHERE id='tk-stale';")"
check "building 61' → attempts bumped lên 2" 2 "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT attempts FROM tickets WHERE id='tk-stale';")"
grep -q "mốc lane-timeout" "$LOG" && ok "log 1 dòng mốc lane-timeout" || bad "thiếu log mốc lane-timeout"
run_tick  # idempotent: chạy lại không đếm đôi
check "chạy lại → attempts KHÔNG đếm đôi (vẫn 2)" 2 "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT attempts FROM tickets WHERE id='tk-stale';")"
check "chạy lại → vẫn blocked" blocked "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-stale';")"

fixture true full
sqlite3 "$FIX/team-chat/team-chat.db" "
  DELETE FROM tickets;
  INSERT INTO tickets (id,room,identifier,status,attempts,created_at,updated_at)
    VALUES ('tk-fresh','orca','HOI-37b','building',1,1,$((NOW_TS - 1800)));
"
run_tick
check "building 30' → giữ nguyên building" building "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT status FROM tickets WHERE id='tk-fresh';")"
check "building 30' → last_error rỗng (lane-timeout không đụng)" "" "$(sqlite3 "$FIX/team-chat/team-chat.db" "SELECT coalesce(last_error,'') FROM tickets WHERE id='tk-fresh';")"

echo "──"
echo "PASS=$pass FAIL=$fail  (fixture $T)"
rm -rf "$T"
[ "$fail" -eq 0 ]
