// worktree-audit — kỷ luật worktree (HOI-47, mở rộng rule 10 autonomy.md): pure audit
// flag worktree cần dọn — không tên chuẩn `hoi-<id>-*` hoặc không worker sống.
//
// Đầu vào:
//   list    = output `git worktree list --porcelain` đã parse thành
//             [{ path, head?, branch? }] (branch có thể null cho detached/bare)
//   workers = [{ name, worktree?, branch?, alive }] — worker đang ngồi ghế.
//
// Quy tắc:
// - worktree chính (path === opts.mainPath) luôn giữ.
// - tên chuẩn = basename(path) khớp opts.namePattern (mặc định /^hoi-\d+-[\w.-]+$/).
//   Cho phép mở rộng qua opts.namePattern (nhánh story/sync có pattern riêng).
// - sống = có worker alive trùng worktree path (đúng/basename) HOẶC branch.
//
// Trả { cleanup: [{ path, branch, name, reason }], keep: [{ path, branch, name }] } — KHÔNG throw,
// entry thiếu path bị bỏ qua (tolerant, như room-info).
import { basename } from 'node:path'

const DEFAULT_NAME_PATTERN = /^hoi-\d+-[\w.-]+$/

export function auditWorktrees(list, opts = {}) {
  const entries = Array.isArray(list) ? list : []
  const workers = Array.isArray(opts.workers) ? opts.workers : []
  const pattern = opts.namePattern ?? DEFAULT_NAME_PATTERN
  const mainPath = opts.mainPath
  const cleanup = []
  const keep = []

  for (const entry of entries) {
    if (!entry || typeof entry.path !== 'string' || entry.path === '') {continue}
    if (mainPath && entry.path === mainPath) {
      keep.push({ path: entry.path, branch: entry.branch ?? null, name: basename(entry.path) })
      continue
    }
    const name = basename(entry.path)
    const worker = workers.find(
      (w) =>
        w &&
        w.alive === true &&
        (w.worktree === entry.path ||
          (typeof w.worktree === 'string' && basename(w.worktree) === name) ||
          (entry.branch && w.branch === entry.branch)),
    )
    if (!pattern.test(name)) {
      cleanup.push({ path: entry.path, branch: entry.branch ?? null, name, reason: 'ten-khong-chuan' })
    } else if (!worker) {
      cleanup.push({ path: entry.path, branch: entry.branch ?? null, name, reason: 'khong-worker-song' })
    } else {
      keep.push({ path: entry.path, branch: entry.branch ?? null, name })
    }
  }
  return { cleanup, keep }
}
