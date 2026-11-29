// HOI-41 slice 1 — ticket dependency graph: ticket blocked tự mở (planning)
// khi TẤT CẢ tiền nhiệm trong depends_on đã done. Module thuần + 1 hàm DB
// (readyToUnblock) — bin autonomy-cron-run.sh gọi 1 lần mỗi tick (sau
// lane-timeout, trước decide). KHÔNG DAG render/UI/Linear relation (slice sau).
// Idempotent: UPDATE ... WHERE status='blocked' — ticket đã mở, tick kế không
// thấy lại; đồng thời chặn đếm đôi khi 2 host tick chéo.

// "HOI-40, HOI-42," → ['HOI-40','HOI-42'] — parse an toàn: trim + bỏ rỗng.
export function parseDeps(raw) {
  return String(raw ?? '').split(',').map((s) => s.trim()).filter(Boolean)
}

// rows = ticket blocked có depends_on; doneIds = Set identifier tiền nhiệm done.
// Trả đúng ticket mà MỌI depends_on ∈ doneIds. depends_on rỗng → không đụng.
export function unblockableTickets(rows, doneIds) {
  const done = new Set(Array.isArray(doneIds) ? doneIds : [])
  return (Array.isArray(rows) ? rows : []).filter((t) => {
    if (!t) { return false }
    const deps = parseDeps(t.depends_on)
    return deps.length > 0 && deps.every((d) => done.has(d))
  })
}

// readyToUnblock(db) — quét ticket blocked có depends_on, mở ticket đủ điều
// kiện (status='planning', last_error=''), trả list identifier đã mở.
export function readyToUnblock(db) {
  const blocked = db.prepare(
    "SELECT id, identifier, depends_on FROM tickets WHERE status='blocked' AND depends_on IS NOT NULL AND depends_on != ''"
  ).all()
  const doneIds = db.prepare("SELECT identifier FROM tickets WHERE status='done'").all().map((r) => r.identifier)
  const open = unblockableTickets(blocked, doneIds)
  const now = Date.now()
  for (const t of open) {
    db.prepare("UPDATE tickets SET status='planning', last_error='', updated_at=? WHERE id=? AND status='blocked'")
      .run(now, t.id)
  }
  return open.map((t) => t.identifier)
}
