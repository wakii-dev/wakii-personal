// HOI-71 — snooze + nhắc việc thông minh: captain đặt mốc nhắc lại cho việc
// chưa xong bằng lệnh room `snooze <id> <15m|30m|1h|2h|24h|HH:mm> [lý do]`;
// tick quét entry đến hạn + lane rảnh + room không bận → đẩy lại tin ⏰ rồi
// xoá entry. kv-backed (bảng kv, prefix team.chat.snooze.<room>.<id>) — sống
// qua restart + multi-host cùng DB. Pattern pending announce + claimRoomPolicy
// Posted trong lib/team-db.mjs. KHÔNG mở connection mới — db truyền vào.
export const SNOOZE_PREFIX = 'team.chat.snooze.'
const FIRED_PREFIX = `${SNOOZE_PREFIX}fired.`
const DURATIONS = {
  '15m': 15 * 60_000,
  '30m': 30 * 60_000,
  '1h': 60 * 60_000,
  '2h': 2 * 60 * 60_000,
  '24h': 24 * 60 * 60_000
}
const LANE_BUSY_STATES = ['planning', 'building', 'review', 'pr_open']
const ROOM_BUSY_MS = 10 * 60_000

// Parse 1 tin room thành lệnh snooze. Trả null khi không khớp — caller bỏ qua.
// Duration → {dueMs} (offset, caller cộng now); HH:mm → {dueAt} tuyệt đối,
// lần xảy tới kế tiếp (đã qua mốc hôm nay → ngày mai, qua 00:00).
export function parseSnoozeCommand(text, nowMs = Date.now()) {
  const t = String(text || '').trim()
  const m = t.match(
    /^snooze\s+([A-Za-z][A-Za-z0-9._-]*)\s+(15m|30m|1h|2h|24h|\d{1,2}:\d{2})(?:\s+([\s\S]+))?$/
  )
  if (m) {
    const [, id, due, reason = ''] = m
    if (due.includes(':')) {
      const [h, min] = due.split(':').map(Number)
      if (h > 23 || min > 59) {
        return null
      }
      const d = new Date(nowMs)
      let dueAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, min).getTime()
      if (dueAt <= nowMs) {
        dueAt += 24 * 60 * 60_000
      }
      return { action: 'set', id, dueAt, reason: reason.trim() }
    }
    return { action: 'set', id, dueMs: DURATIONS[due], reason: reason.trim() }
  }
  if (/^snooze\s+list\s*$/.test(t)) {
    return { action: 'list' }
  }
  const c = t.match(/^snooze\s+cancel\s+([A-Za-z][A-Za-z0-9._-]*)\s*$/)
  if (c) {
    return { action: 'cancel', id: c[1] }
  }
  return null
}

export function snoozeSet(db, room, id, dueAt, text, reason = '') {
  db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
    `${SNOOZE_PREFIX + room}.${id}`,
    JSON.stringify({ id, room, text, dueAt, reason, createdAt: Date.now() }),
    Date.now()
  )
}

// Parse an toàn: row kv hỏng (bug khác ghi tay) → skip, không giết scan mọi room.
const parseRow = (r) => {
  try {
    return JSON.parse(r.value)
  } catch {
    return null
  }
}

export function snoozeList(db, room) {
  return db
    .prepare('SELECT key, value FROM kv WHERE key LIKE ? ORDER BY updated_at')
    .all(`${SNOOZE_PREFIX + room}.%`)
    .filter((r) => !r.key.startsWith(FIRED_PREFIX))
    .map(parseRow)
    .filter(Boolean)
}

// Trả true khi có xoá, false khi entry không tồn tại.
export function snoozeCancel(db, room, id) {
  return db.prepare('DELETE FROM kv WHERE key = ?').run(`${SNOOZE_PREFIX + room}.${id}`).changes > 0
}

// Mọi entry đến hạn (mọi room) — loại key fired (claim) khỏi scan.
export function dueSnoozes(db, nowMs) {
  return db
    .prepare('SELECT key, value FROM kv WHERE key LIKE ? ORDER BY updated_at')
    .all(`${SNOOZE_PREFIX}%`)
    .filter((r) => !r.key.startsWith(FIRED_PREFIX))
    .map(parseRow)
    .filter((s) => s && s.dueAt <= nowMs)
}

// Điều kiện đẩy (pure, chốt cứng): đến hạn + lane rảnh (room không có ticket
// planning/building/review/pr_open) + room không bận (tin cuối KHÔNG phải
// captain trong 10p gần nhất). Thiếu điều kiện → false, tick kế thử lại.
export function shouldPushSnooze(db, room, snooze, nowMs) {
  if (!snooze || snooze.room !== room || snooze.dueAt > nowMs) {
    return false
  }
  const placeholders = LANE_BUSY_STATES.map(() => '?').join(',')
  const lane = db
    .prepare(
      `SELECT 1 FROM tickets WHERE room = ? AND archived_at = 0 AND status IN (${placeholders}) LIMIT 1`
    )
    .get(room, ...LANE_BUSY_STATES)
  if (lane) {
    return false
  }
  const last = db
    .prepare('SELECT sender, ts FROM messages WHERE room = ? ORDER BY id DESC LIMIT 1')
    .get(room)
  if (last && last.sender === 'captain' && last.ts > nowMs - ROOM_BUSY_MS) {
    return false
  }
  return true
}

// Claim chết giữa claim/release (host crash trước appendLine) không được kẹt
// entry vĩnh viễn — claim cũ quá TTL coi như thải, host sống chiếm lại.
export const SNOOZE_CLAIM_TTL_MS = 5 * 60_000

// Claim nguyên tử chống double-push 2 host: thắng mới appendLine + xoá entry.
export function claimSnoozeFired(db, room, id, nowMs = Date.now()) {
  const key = `${FIRED_PREFIX + room}.${id}`
  db.prepare('DELETE FROM kv WHERE key = ? AND updated_at < ?').run(
    key,
    nowMs - SNOOZE_CLAIM_TTL_MS
  )
  return (
    db
      .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(key, String(nowMs), nowMs).changes > 0
  )
}

// Nhả claim: appendLine fail → tick kế retry; push xong → xoá cho phép snooze
// lại cùng id lần sau (claim còn đứng sẽ chặn push oan).
export function releaseSnoozeFired(db, room, id) {
  db.prepare('DELETE FROM kv WHERE key = ?').run(`${FIRED_PREFIX}${room}.${id}`)
}
