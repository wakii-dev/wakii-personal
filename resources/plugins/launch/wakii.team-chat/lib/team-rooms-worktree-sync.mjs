// Sync rooms ↔ worktree hiện tại: worktree sống chưa bind → tạo/gán room.
// Ngược chiều sweep trong main (worktree mất → deleted). Thuần — test bởi
// tests/team-rooms-worktree-sync.test.mjs.

export function slugifyRoomName(p) {
  const leaf = String(p || '').replace(/\\/g, '/').split('/').filter(Boolean).pop() || ''
  return leaf.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
}

// Trả { rooms, dirty } — rooms đã sync (không mutate bản gốc), dirty = có đổi.
// Quy tắc: path đã bind (open) → bỏ qua; room mở chưa worktree cùng slug → gán
// bind (room ma); slug trống/chưa bind → tạo mới (đè room deleted như room-create);
// slug open đã bind worktree khác → không cướp.
export function planRoomSync(roomsIn, paths) {
  const rooms = { ...(roomsIn || {}) }
  const normWt = (p) => String(p || '').replace(/\\/g, '/').toLowerCase()
  const bound = new Set(Object.values(rooms)
    .filter((m) => m && m.status !== 'deleted' && m.worktree)
    .map((m) => normWt(m.worktree)))
  let dirty = false
  for (const p of paths || []) {
    if (bound.has(normWt(p))) continue
    const room = slugifyRoomName(p)
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(room)) continue
    const cur = rooms[room]
    if (cur && cur.status !== 'deleted' && cur.worktree) continue
    if (cur && cur.status !== 'deleted' && !cur.worktree) { rooms[room] = { ...cur, worktree: p } } // room ma → gán bind
    else rooms[room] = { feature: room, repo: '', worktree: p, status: 'open', createdAt: Date.now() }
    bound.add(normWt(p))
    dirty = true
  }
  return { rooms, dirty }
}
