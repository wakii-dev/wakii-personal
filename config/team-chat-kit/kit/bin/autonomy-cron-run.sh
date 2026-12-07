#!/bin/bash
# autonomy-cron-run.sh — Tier 3 headless captain loop (CEO duyệt design 14/11).
# Cron 7 phút chạy tick này: guard settings → đọc tickets chưa terminal →
# spawn claude -p xử 1 ticket (attempts cap 2, KHÔNG merge, timeout 20') →
# hết việc 3 vòng liên tiếp → TỰ XÓA cron entry của mình + post 🏖 vào room.
# enabled=false (toggle off) → cũng tự xóa cron (kill switch kép).
#
# Cài:   autonomy-cron-run.sh install     → entry */7 * * * * vào crontab
# Xóa:   autonomy-cron-run.sh uninstall  → grep -v entry ra khỏi crontab
# Chạy:  autonomy-cron-run.sh (default tick; cron gọi entry này)
#
# Env instance dev: ORCA_USER_DATA_PATH (mặc định <home>/Library/Application
# Support/orca-dev) — mọi đọc settings/tickets + claude spawn đều derive từ nó.
# KHÔNG đụng production orca; KHÔNG merge PR; KHÔNG rehash (captain lo sau).
set -u

# cron env tối thiểu — tự nạp PATH cho node/sqlite3/claude (nvm + homebrew).
# Guard: PATH gọi sẵn có node (test shim/kệ thừa kế) → KHÔNG đè — shim/thứ tự
# caller phải thắng, cron env trống mới nạp default.
command -v node >/dev/null 2>&1 || \
  export PATH="$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -1)/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

BIN="$(cd "$(dirname "$0")" && pwd)"
PLUGIN_ROOT="$(cd "$BIN/../.." && pwd)"
LOG="${AUTONOMY_CRON_LOG:-/tmp/autonomy-cron.log}"
STATE="${AUTONOMY_CRON_STATE:-/tmp/autonomy-cron-empty}"
LOCK="${AUTONOMY_CRON_LOCK:-/tmp/autonomy-cron.lock}"
ROOM="${AUTONOMY_CRON_ROOM:-orca}"
MAX_EMPTY="${AUTONOMY_CRON_MAX_EMPTY:-3}"
MAX_ATTEMPTS="${AUTONOMY_CRON_MAX_ATTEMPTS:-2}"
CLAUDE_TIMEOUT_S="${AUTONOMY_CRON_TIMEOUT:-1200}"   # 20 phút
LANE_TIMEOUT_MIN="${AUTONOMY_CRON_LANE_TIMEOUT:-60}"  # HOI-37: building > 60' → blocked
USER_DATA="${ORCA_USER_DATA_PATH:-$HOME/Library/Application Support/orca-dev}"
# Legacy storage dir giữ nguyên: builtin (src/main/team-chat) đọc/ghi cùng slot
# plugins-data/wakii.team-chat/storage.json (data user cũ — xem TEAM_CHAT_LEGACY_STORAGE_ID).
STORAGE="$USER_DATA/plugins-data/wakii.team-chat/storage.json"
DB="$USER_DATA/team-chat/team-chat.db"

export ORCA_USER_DATA_PATH="$USER_DATA"

log() { echo "[$(date '+%F %T')] $*"; }

# ── log rotate đơn giản: >5MB giữ 2000 dòng cuối ────────────────────────────
rotate_log() {
  [ -f "$LOG" ] || return 0
  [ "$(stat -f %z "$LOG" 2>/dev/null || echo 0)" -gt 5242880 ] || return 0
  tail -2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
}

# ── cron self-delete: grep -v entry của mình ra khỏi crontab ────────────────
cron_uninstall() {
  ( crontab -l 2>/dev/null | grep -v 'autonomy-cron-run' || true ) | crontab - 2>/dev/null
  log "cron entry autonomy-cron-run đã tự xóa"
}

# ── post vào room qua team-chat bin (claudeRoot ~ default; env đã dev) ──────
room_post() {
  "$HOME/.claude/bin/team-chat" send "$1" --from autonomy-cron --role system --channel "$ROOM" >> "$LOG" 2>&1 || \
  log "post room fail (không chặn)"
}

# ── settings qua node -e (unwrap không cần — storage.json lưu shape normalize) ─
read_settings() {
  node -e '
    const fs = require("fs")
    try {
      const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
      const s = d["team.chat.autonomy." + process.argv[2]] || null
      process.stdout.write(JSON.stringify(s))
    } catch { process.stdout.write("null") }
  ' "$STORAGE" "$ROOM" 2>/dev/null
}

# ── tickets chưa terminal từ DB dev (read-only, busy-timeout cho khóa app) ──
read_tickets() {
  # HOI-34 guard (b): loại ticket đã có dispatch_id (đã claim) — check DB
  # trước khi spawn, ticket có người nhận không bao giờ tới decideTick.
  sqlite3 "file:$DB?mode=ro" \
    "SELECT coalesce(json_group_array(json_object('id',id,'identifier',identifier,'status',status,'attempts',attempts,'created_at',created_at)),'[]')
     FROM tickets WHERE room='$ROOM' AND status IN ('queued','planning','building','review')
       AND (dispatch_id IS NULL OR dispatch_id='');" 2>/dev/null || echo "[]"
}

# ── HOI-34 guard (a): captain pane còn sống → KHÔNG spawn headless ──────────
# Row captain trong workers DB + pane handle còn trong `orca terminal list`.
# Query fail → coi KHÔNG live (fail-open như watchdog) — guard (b) SQL vẫn chặn.
captain_live() {
  # shellcheck disable=SC1091
  [ -f "$PLUGIN_ROOT/lib/resolve-orca-bin.sh" ] && . "$PLUGIN_ROOT/lib/resolve-orca-bin.sh" >/dev/null 2>&1
  command -v "$ORCA_BIN" >/dev/null 2>&1 || [ -x "${ORCA_BIN:-/nonexistent}" ] || return 1
  local pane
  pane="$(sqlite3 "file:$DB?mode=ro" "SELECT pane FROM workers WHERE room='$ROOM' AND name='captain' LIMIT 1;" 2>/dev/null | head -1)"
  [ -n "$pane" ] || return 1
  "$ORCA_BIN" terminal list --json 2>/dev/null | grep -q "\"handle\":\"$pane\""
}

repo_cwd() {
  sqlite3 "file:$DB?mode=ro" "SELECT worktree FROM rooms WHERE id='$ROOM';" 2>/dev/null | head -1
}

mark_blocked() {
  local ids="$1" now; now="$(date +%s)"
  for id in ${ids//,/ }; do
    sqlite3 "$DB" "UPDATE tickets SET status='blocked', last_error='attempts cap $MAX_ATTEMPTS (autonomy-cron)', updated_at=$now WHERE id='$id' AND status IN ('queued','planning','building','review');" 2>/dev/null
  done
}

bump_attempts() {
  local id="$1" now; now="$(date +%s)"
  sqlite3 "$DB" "UPDATE tickets SET attempts=attempts+1, updated_at=$now WHERE id='$id';" 2>/dev/null
}

# ── HOI-37 slice 1: lane timeout cứng — building quá 60' → blocked + bàn giao ─
# Idempotent: chỉ block ticket ĐANG 'building' (tick kế không tìm thấy lại).
read_building_tickets() {
  sqlite3 "file:$DB?mode=ro" \
    "SELECT coalesce(json_group_array(json_object('id',id,'identifier',identifier,'status',status,'attempts',attempts,'updated_at',updated_at)),'[]')
     FROM tickets WHERE room='$ROOM' AND status='building';" 2>/dev/null || echo "[]"
}

lane_stale_ids() {
  node --input-type=module -e '
    import { staleLaneIds } from "file://'"$PLUGIN_ROOT"'/lib/autonomy-lane-timeout.mjs"
    let s = null, t = []
    try { s = JSON.parse(process.argv[1]) } catch {}
    try { t = JSON.parse(process.argv[2]) } catch {}
    process.stdout.write(JSON.stringify(staleLaneIds({
      settings: s, tickets: t,
      timeoutMin: parseInt(process.env.AUTONOMY_CRON_LANE_TIMEOUT || "60", 10),
    })))
  ' "$1" "$(read_building_tickets)" 2>>"$LOG"
}

# ── HOI-44 slice 1: ping sức khỏe — kv health:lastTickAt + 1 dòng snapshot/tick ─
record_last_tick() {
  local ms; ms="$(date +%s)000"
  sqlite3 "$DB" "INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES ('health:lastTickAt', '$ms', $ms);" 2>/dev/null
}

health_line() {
  node --input-type=module -e '
    import { healthSnapshot, healthLogLine } from "file://'"$PLUGIN_ROOT"'/kit/lib/autonomy-health.mjs"
    import { DatabaseSync } from "node:sqlite"
    let db = null
    try {
      db = new DatabaseSync(process.argv[1])
      db.exec("PRAGMA busy_timeout=5000")
      process.stdout.write(healthLogLine(healthSnapshot(db)))
    } catch { process.stdout.write("sức khỏe: đọc DB fail (không chặn)") }
    finally { try { if (db) db.close() } catch {} }
  ' "$DB" 2>>"$LOG"
}

mark_lane_timeout() {
  local ids="$1" now; now="$(date +%s)"
  for id in ${ids//,/ }; do
    sqlite3 "$DB" "UPDATE tickets SET status='blocked', last_error='lane timeout ${LANE_TIMEOUT_MIN}m (building)', attempts=attempts+1, updated_at=$now WHERE id='$id' AND status='building';" 2>/dev/null \
      && log "mốc lane-timeout: ticket $id blocked (building > ${LANE_TIMEOUT_MIN}m)"
  done
}

# ── HOI-41 slice 1: dependency graph — blocked tự mở khi đủ tiền nhiệm done ──
# Gọi 1 lần mỗi tick TRƯỚC decide (sau lane-timeout).
unblock_ready() {
  node --input-type=module -e '
    import { readyToUnblock } from "file://'"$PLUGIN_ROOT"'/lib/autonomy-ticket-deps.mjs"
    import { DatabaseSync } from "node:sqlite"
    let db = null
    try {
      db = new DatabaseSync(process.argv[1])
      db.exec("PRAGMA busy_timeout=5000")
      process.stdout.write(JSON.stringify(readyToUnblock(db)))
    } catch { process.stdout.write("[]") }
    finally { try { if (db) db.close() } catch {} }
  ' "$DB" 2>>"$LOG"
}

# ── claude -p headless, timeout tự quản (macOS không có GNU timeout) ────────
# Prompt ngắn, 1 ticket — context nhỏ theo design. KHÔNG gh pr merge.
# HOI-26: nhúng AUTONOMY MODE gate lớn/nhỏ + fence (POLICY room post 1 lần
# nên bản mới phải đi theo brief).
claude_prompt() {
  local tid="$1" ident="$2" room="$ROOM"
  printf '%s' "Xử lý 1 ticket chưa terminal cao nhất: sqlite3 đọc team-chat.db (bảng tickets, room #$room) ticket id=$tid identifier=$ident + POLICY trong room #$room qua team-chat read (tự động ĐÃ DUYỆT, không cần hỏi) → làm việc trong repo hiện tại → commit (KHÔNG đính Co-Authored-By AI) → tạo PR (KHÔNG bao giờ gh pr merge) → cập nhật tickets DB (status + pr_url) → post 1 tin mốc vào room #$room → thoát. AUTONOMY MODE — GATE NHỎ (plan kỹ thuật/gate code/test strategy) tự chốt kèm lý do; GATE LỚN (đổi scope ngoài issue/thiết kế lớn/tốn tiền/migration phá dữ liệu/secret/release workflow/permission) → ticket blocked + hỏi CEO, KHÔNG tự làm. FENCE: verify-fail 2 lần cùng nguyên nhân → dừng + hỏi CEO."
}

run_claude() {
  local tid="$1" ident="$2" cwd="$3" elapsed=0
  local prompt; prompt="$(claude_prompt "$tid" "$ident")"
  # BO-001C — seam quyen 1 nguồn: chi full-access moi bypass (fail-closed).
  local perm_args=""
  if [ "${ORCA_CHAT_PERMISSION_MODE:-}" = "full-access" ]; then
    perm_args="--dangerously-skip-permissions"
  fi
  (
    cd "$cwd" || exit 3
    claude -p "$prompt" $perm_args >> "$LOG" 2>&1
  ) &
  local pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    sleep 10; elapsed=$((elapsed + 10))
    if [ "$elapsed" -ge "$CLAUDE_TIMEOUT_S" ]; then
      log "claude -p vượt timeout ${CLAUDE_TIMEOUT_S}s → kill $pid"
      pkill -P "$pid" 2>/dev/null; kill -9 "$pid" 2>/dev/null
      return 124
    fi
  done
  wait "$pid"; return $?
}

tick() {
  rotate_log
  # single-instance: tick trước còn chạy (claude tới 20') → tick này bỏ qua
  # (queue nội bộ; maxConcurrent 2 = 2 entry cron song song cũng bị lock chặn 1).
  # HOI-44: tick crash SIGKILL không chạy trap EXIT → lock mồ côi chặn mọi tick
  # sau; lock già hơn 25' (tick dài nhất 20' + chữ ký) → coi chết, dọn + thử lại 1 lần.
  if ! mkdir "$LOCK" 2>/dev/null; then
    if [ -d "$LOCK" ] && [ -z "$(find "$LOCK" -maxdepth 0 -mmin -25 2>/dev/null)" ]; then
      log "lock mồ côi (>25') → dọn + chiếm lại"
      rmdir "$LOCK" 2>/dev/null
      mkdir "$LOCK" 2>/dev/null || { log "tick bỏ qua — lock còn (tick trước đang chạy)"; return 0; }
    else
      log "tick bỏ qua — lock còn (tick trước đang chạy)"; return 0
    fi
  fi
  trap 'rmdir "$LOCK" 2>/dev/null' EXIT
  # HOI-44: ping sức khỏe mỗi tick — ghi kv lastTickAt rồi log 1 dòng snapshot
  record_last_tick
  log "$(health_line)"

  local settings tickets decision stale_ids opened ident
  settings="$(read_settings)"
  # HOI-37: lane timeout chạy TRƯỚC decide — ticket building stale phải rơi khỏi pick
  stale_ids="$(lane_stale_ids "$settings")" || stale_ids=""
  [ -n "$stale_ids" ] && [ "$stale_ids" != "[]" ] && mark_lane_timeout "$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).join(","))' "$stale_ids")"
  # HOI-41: mở ticket blocked đủ tiền nhiệm trước decide — pick thấy trạng thái mới
  opened="$(unblock_ready)" || opened="[]"
  if [ -n "$opened" ] && [ "$opened" != "[]" ]; then
    for ident in $(node -e 'process.stdout.write(JSON.parse(process.argv[1]).join(" "))' "$opened"); do
      log "mốc deps: ticket $ident đủ tiền nhiệm done → planning"
    done
  fi
  tickets="$(read_tickets)"
  # HOI-34 guard (a): captain pane sống → decideTick không spawn — CHỈ áp cho
  # v1 headless fallback (Autonomy v2: spawn = bot hand-off trong room, captain
  # online là đúng vai điều phối, bot mới là người làm — CEO directive 22/11).
  local CAPTAIN_LIVE=0
  if [ "${ORCA_AUTONOMY_V1_SPAWN:-0}" = "1" ] && captain_live; then CAPTAIN_LIVE=1; log "captain pane sống → bỏ qua spawn headless v1 (guard HOI-34)"; fi
  export AUTONOMY_CRON_CAPTAIN_LIVE="$CAPTAIN_LIVE"
  decision="$(node --input-type=module -e '
    import { decideTick } from "file://'"$PLUGIN_ROOT"'/lib/autonomy-cron-decide.mjs"
    let s = null, t = []
    try { s = JSON.parse(process.argv[1]) } catch {}
    try { t = JSON.parse(process.argv[2]) } catch {}
    const r = decideTick({
      settings: s, tickets: t,
      emptyCount: parseInt(process.env.AUTONOMY_CRON_EMPTY || "0", 10),
      maxEmpty: parseInt(process.env.AUTONOMY_CRON_MAX_EMPTY || "3", 10),
      maxAttempts: parseInt(process.env.AUTONOMY_CRON_MAX_ATTEMPTS || "2", 10),
      captainLive: process.env.AUTONOMY_CRON_CAPTAIN_LIVE === "1",
    })
    process.stdout.write(JSON.stringify(r))
  ' "$settings" "$tickets" 2>>"$LOG")" || { log "decide fail — thoát an toàn"; return 1; }

  local action; action="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).action || "?")' "$decision")"

  case "$action" in
    off)
      # toggle tắt → kill switch kép: xóa cron + dọn state
      cron_uninstall
      rm -f "$STATE"
      ;;
    scope-empty)
      log "scope rỗng → thoát 0 work (giữ cron)"
      ;;
    spawn)
      local tid ident blocked
      tid="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).ticket.id)' "$decision")"
      ident="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).ticket.identifier)' "$decision")"
      blocked="$(node -e 'process.stdout.write((JSON.parse(process.argv[1]).blockedIds || []).join(","))' "$decision")"
      [ -n "$blocked" ] && mark_blocked "$blocked"
      local cwd; cwd="$(repo_cwd)"; cwd="${cwd:-$(pwd)}"
      bump_attempts "$tid"
      printf '0\n' > "$STATE"   # có việc → reset vòng trống
      log "spawn claude -p cho ticket $ident ($tid) cwd=$cwd"
      run_claude "$tid" "$ident" "$cwd"
      ;;
    idle)
      local n; n="$(node -e 'process.stdout.write(String(JSON.parse(process.argv[1]).emptyCount))' "$decision")"
      printf '%s\n' "$n" > "$STATE"
      log "hết việc — vòng trống $n/$MAX_EMPTY"
      ;;
    disband)
      local blocked
      blocked="$(node -e 'process.stdout.write((JSON.parse(process.argv[1]).blockedIds || []).join(","))' "$decision")"
      [ -n "$blocked" ] && mark_blocked "$blocked"
      cron_uninstall
      room_post "🏖 hết việc — cron tự giải tán (đủ $MAX_EMPTY vòng trống)"
      rm -f "$STATE"
      ;;
    *)
      log "action lạ: $action — thoát an toàn"
      return 1
      ;;
  esac
}

# ── main ────────────────────────────────────────────────────────────────────
case "${1:-run}" in
  install)
    ENTRY="*/7 * * * * '$BIN/autonomy-cron-run.sh' >> '$LOG' 2>&1"
    ( crontab -l 2>/dev/null | grep -v 'autonomy-cron-run' || true; echo "$ENTRY" ) | crontab - \
      && log "cron cài: $ENTRY" || { log "cài cron FAIL"; exit 1; }
    ;;
  uninstall)
    cron_uninstall
    ;;
  run)
    tick >> "$LOG" 2>&1
    ;;
  *)
    echo "usage: autonomy-cron-run.sh [install|uninstall|run]" >&2
    exit 2
    ;;
esac
