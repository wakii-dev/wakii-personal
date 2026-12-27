// HOI-56 — plan-gate DB: phân loại file + quyết định block/allow cho hook
// PreToolUse (bin/plan-gate-db-hook). Bảng extension code sống 1 nơi duy nhất
// ở đây — hook + test cùng import. Module thuần: không import gì, không đụng
// DB — query gate nằm ở wrapper, kết quả đưa vào decidePlanGate qua tham số.
export const CODE_EXTENSIONS = [
  '.ts', '.tsx', '.mts', '.cts', '.mjs', '.cjs', '.js', '.jsx',
  '.json', '.swift', '.rs', '.py', '.go', '.java', '.kt', '.rb',
  '.php', '.sh', '.bash', '.zsh', '.css', '.scss', '.less', '.html',
  '.htm', '.vue', '.svelte', '.dart', '.sql', '.yaml', '.yml', '.toml',
]

export function isCodeFile(filePath) {
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase()
  // file không đuôi (bin script bash/node) = code — mặc định an toàn.
  if (filePath.lastIndexOf('.') <= filePath.lastIndexOf('/')) {return true}
  return CODE_EXTENSIONS.includes(ext)
}

// CHO PHÉP không cần gate (spec §2): file test (*.test.* / *.spec.* — TDD test
// trước), docs (.md), mindmap (.wakii), file trong /tmp hoặc tmpdir hệ thống
// (evidence + fixture), file non-code ngoài bảng extension (ảnh/binary — spec §3
// bảng isCodeFile là ranh giới "code cần gate"). Còn lại = 'code'.
export function classifyPath(filePath, { tmpdir = '' } = {}) {
  const base = filePath.slice(filePath.lastIndexOf('/') + 1).toLowerCase()
  if (/\.test\./.test(base) || /\.spec\./.test(base)) {return 'exempt'}
  if (base.endsWith('.md') || base.endsWith('.wakii')) {return 'exempt'}
  if (filePath.startsWith('/tmp/') || (tmpdir && (filePath === tmpdir || filePath.startsWith(`${tmpdir  }/`)))) {return 'exempt'}
  if (!isCodeFile(filePath)) {return 'exempt'} // P2-1: bảng extension sống trong decision path, không chỉ cho test
  return 'code'
}

// Quyết block/allow từ classification + trạng thái gate DB (đã query bên wrapper).
// dbError != null → BLOCK fail-loud kèm lỗi (an toàn đè lên tiện, spec §2).
// P2-4: so sánh prefix chuẩn hoá separator — không import fs/path (lib thuần);
// caller (hook) resolve realpath trước khi truyền resolvedFilePath/worktree.
function normalizePfx(p) {
  let s = String(p ?? '').replace(/\\/g, '/')
  while (s.length > 1 && s.endsWith('/')) {s = s.slice(0, -1)}
  return s
}

export function decidePlanGate({ filePath, gateStatus, gateId = '', dbError = null, tmpdir = '', worktree = '', resolvedFilePath = '' } = {}) {
  const cls = classifyPath(String(filePath ?? ''), { tmpdir })
  if (cls === 'exempt') {return { decision: 'allow', reason: '', cls }}
  if (dbError) {
    return {
      decision: 'block',
      cls,
      reason: `BLOCK plan-gate (lỗi DB: ${dbError}) — fail-loud, không fail-open. Fix DB rồi thử lại, hoặc \`team-chat plan\` + nhờ captain duyệt.`,
    }
  }
  if (gateStatus === 'approved') {
    // P2-4: gate approved chỉ áp dụng file trong worktree — chống ghi chéo worktree
    const wt = normalizePfx(worktree)
    const fp = normalizePfx(resolvedFilePath || filePath)
    if (wt && fp !== wt && !fp.startsWith(`${wt  }/`)) {
      return {
        decision: 'block',
        cls,
        reason:
          `BLOCK plan-gate (gate ${gateId}): "${filePath}" nằm ngoài worktree — gate approved chỉ áp dụng file trong ${worktree}. ` +
          'Đọc/ghi file khác worktree phải có gate riêng (`team-chat plan` từ worktree đó hoặc nhờ captain mở).',
      }
    }
    return { decision: 'allow', reason: '', cls }
  }
  const withGate = gateId ? ` (gate ${gateId})` : ''
  return {
    decision: 'block',
    cls,
    reason:
      `BLOCK plan-gate${withGate}: "${filePath}" là file code mà worktree này chưa có gate approved${ 
      gateStatus === 'pending' ? ' — [PLAN] đang chờ duyệt, đừng ghi trước.' : ' (không có gate).' 
      } Chạy \`team-chat plan "<files> | <tests> | <thời gian>"\` rồi chờ captain duyệt (RECEIPT gate CLOSED).`,
  }
}
