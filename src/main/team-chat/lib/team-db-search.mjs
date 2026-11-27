// HOI-64 — searchMessages tách từ team-db.mjs (max-lines 600) — move only.
// HOI-54 — room search full-text v1: LIKE escape trên json_extract(payload,
// '$.text') (search ĐÚNG text tin, không dính key JSON). FTS5 là upgrade path
// (cần migration + trigger đồng bộ) — DB ~1MB, idx_msg_room_ts + scan room là đủ.
// HOI-64 — filter tùy chọn backward-compatible: sender LIKE (prefix), kind =,
// since/until cắt theo ts; field bỏ qua khi undefined/rỗng → hành vi cũ.
export function searchMessages(db, room, query, { limit = 50, sender, kind, since, until } = {}) {
  const q = String(query || '').trim()
  if (!q) {
    return []
  }
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`)
  const where = [
    'room = ?',
    'json_valid(payload)',
    "json_extract(payload, '$.text') LIKE '%' || ? || '%' ESCAPE '\\'"
  ]
  const args = [room, escaped]
  if (sender !== undefined && sender !== null && String(sender) !== '') {
    where.push('sender LIKE ?')
    args.push(`${String(sender)}%`)
  }
  if (kind !== undefined && kind !== null && String(kind) !== '') {
    where.push('kind = ?')
    args.push(String(kind))
  }
  if (Number(since) > 0) {
    where.push('ts >= ?')
    args.push(Number(since))
  }
  if (Number(until) > 0) {
    where.push('ts <= ?')
    args.push(Number(until))
  }
  return db
    .prepare(`SELECT id, sender, role, kind, payload, ts FROM messages
    WHERE ${where.join(' AND ')}
    ORDER BY ts DESC LIMIT ?`)
    .all(...args, limit)
    .map((m) => {
      let text = ''
      try {
        text = JSON.parse(m.payload).text ?? ''
      } catch {
        text = String(m.payload ?? '')
      }
      return { id: m.id, sender: m.sender, role: m.role, kind: m.kind, text, ts: m.ts }
    })
}
