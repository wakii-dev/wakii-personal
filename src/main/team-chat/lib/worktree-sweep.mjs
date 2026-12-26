// HOI-53 mục 1 — sweep worktree tự động: ticket done-flip xong, room worktree
// không còn việc (không ticket non-terminal, không worker sống) và không phải
// path giữ (repo chính) → remove qua seam (`orca worktree rm`). Pure lib —
// caller (main.mjs) đọc rooms/tickets/workers DB + implement remove.
// An toàn trước hết: room active KHÔNG BAO GIỜ vào danh sách; remove lỗi chỉ
// log — tick kế thử lại (room chưa bị xoá khỏi registry thì candidate lại
// xuất hiện; room đã remove khỏi Orca thì rooms DB cập nhật theo registry).

// Candidates = room có worktree, không active, path không thuộc keepPaths.
// rooms: [{id, worktree}]; activeRooms: Set room id có việc đang chạy.
// rootAllow (captain verify 15/11, P0 fence): chỉ sweep path NẰM TRONG root
// này (child worktrees của Orca, vd ~/orca/workspaces/...). Path ngoài root
// (primary checkouts: ~/Desktop/projects, ~/Documents — room #orca trỏ thẳng
// repo chính) KHÔNG BAO GIỜ được remove, kể cả khi active-check hụt tick.
export function selectSweepRooms({
  rooms = [],
  activeRooms = new Set(),
  keepPaths = [],
  rootAllow = ''
}) {
  const keep = keepPaths.map((p) => String(p).replace(/\/+$/, ''))
  const root = String(rootAllow).replace(/\/+$/, '')
  const out = []
  for (const r of Array.isArray(rooms) ? rooms : []) {
    if (!r || !r.id || !r.worktree) {
      continue
    }
    if (activeRooms.has(r.id)) {
      continue
    }
    const wt = String(r.worktree).replace(/\/+$/, '')
    if (keep.includes(wt)) {
      continue
    }
    if (root && !`${wt}/`.startsWith(`${root}/`)) {
      continue
    }
    out.push({ id: r.id, worktree: wt })
  }
  return out
}

// Remove từng candidate qua seam; lỗi 1 path không giết vòng (failed list,
// log từng đường). candidates rỗng → no-op tuyệt đối (không gọi remove).
export async function sweepWorktrees({ candidates = [], remove, log = () => {} }) {
  const removed = []
  const failed = []
  for (const c of Array.isArray(candidates) ? candidates : []) {
    try {
      await remove(c.worktree)
      removed.push(c.worktree)
      log(`[worktree-sweep] room #${c.id} rác — đã remove ${c.worktree}`)
    } catch (e) {
      failed.push(c.worktree)
      log(`[worktree-sweep] remove ${c.worktree} lỗi: ${(e && e.message) || e}`)
    }
  }
  return { removed, failed }
}
