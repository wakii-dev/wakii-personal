// Đọc message cho PANEL từ team-chat.db (CEO 10/11: reads sang DB, hết JSONL).
// Shape dòng trả về giữ nguyên JSONL cũ {at,from,role,channel,text} — slot
// 'team.chat.tail' + 'team.chat.pageRes' không đổi, panel vô cảm nguồn.
// JSON bus (bus.mjs) chỉ còn phục vụ CLI/bins + writer dual-write.
import { getTeamDb } from './team-db.mjs'
import { TAIL_MAX_JSON_BYTES } from './bus.mjs'

// Slot host cap 256KB — tail vẫn phải cắt cũ-nhất-trước dưới 240KB.
const TAIL_FETCH_ROWS = 6000 // đủ phủ 240KB kể cả dòng 50B

const toLine = (row) => {
  let text = ''
  try {
    text = JSON.parse(row.payload).text ?? ''
  } catch {
    text = String(row.payload ?? '')
  }
  return JSON.stringify({ at: row.ts, from: row.sender, role: row.role, channel: row.room, text })
}

// Tail tổng mọi room (đọc DB), cũ→mới, cắt cũ-nhất-trước khi vượt cap byte.
export const readTailFromDb = () => {
  try {
    const db = getTeamDb()
    if (!db) {
      return []
    }
    const rows = db
      .prepare('SELECT sender, role, payload, ts, room FROM messages ORDER BY id DESC LIMIT ?')
      .all(TAIL_FETCH_ROWS)
      .toReversed()
    const lines = rows.map(toLine)
    // Slot host re-serialize array (escape kép) — đo NGUYÊN cửa sổ
    // Buffer.byteLength(JSON.stringify(window), 'utf8') đúng hotfix 617a8ddf;
    // cắt cũ-nhất-trước (binary search: size cửa sổ giảm đơn điệu theo start),
    // luôn giữ ≥1 tin mới nhất (tin đơn > cap vẫn trả, như readTailDb).
    let lo = 0
    let hi = lines.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (Buffer.byteLength(JSON.stringify(lines.slice(mid)), 'utf8') > TAIL_MAX_JSON_BYTES) {
        lo = mid + 1
      } else {
        hi = mid
      }
    }
    return lines.slice(lo)
  } catch {
    return []
  }
}

// Trang tin CŨ HƠN beforeAt của 1 room (infinite scroll), tối đa limit, tăng ts.
export const readOlderFromDb = (channel, beforeAt, limit = 200) => {
  try {
    const db = getTeamDb()
    if (!db) {
      return []
    }
    const before = Number(beforeAt) || 0
    return db
      .prepare(
        'SELECT sender, role, payload, ts, room FROM messages WHERE room = ? AND ts < ? ORDER BY id DESC LIMIT ?'
      )
      .all(String(channel || 'general'), before, limit)
      .toReversed()
      .map(toLine)
  } catch {
    return []
  }
}
