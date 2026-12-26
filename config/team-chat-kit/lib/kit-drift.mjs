// Kit drift auto-redeploy: so kitHash NGUỒN (sidecar .kit-provides.json —
// installKit ghi vô điều kiện mỗi activate) vs marker .story-team-kit-version
// (ghi sau install thành công). Lệch → gọi lại installKit hiện có (copy
// skills/agents/bin + merge hooks + marker — idempotent sẵn). SessionStart
// hook wrapper gọi qua bin/kit-drift-deploy. Layer L2: kit-bins ← kit-drift
// ← hook-session-start (bin). KHÔNG đụng gì khi thiếu dữ kiện (skip im —
// máy chưa cài kit/plugin chạy riêng vẫn OK), fail-loud đúng 1 dòng khi deploy lỗi.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { baseClaudeHome } from './claude-root.mjs'

const SIDECAR_REL = join('bin', '.kit-provides.json')
const MARKER_NAME = '.story-team-kit-version'

// Marker `version[:kitHash]` (kit cũ không hash → chỉ version) → phần hash, '' nếu không có.
export function markerKitHash(markerText) {
  const s = String(markerText ?? '').trim()
  const i = s.indexOf(':')
  return i === -1 ? '' : s.slice(i + 1).trim()
}

// READ-ONLY. 'drift' → cần re-deploy; 'noop' → khớp; 'skip' → thiếu dữ kiện,
// KHÔNG đụng gì (sidecar vắng/malformed, srcKitRoot mất — worktree bị xoá).
// So hash STORED trong kit.json (semantics trùng installKit — recompute là
// việc của rehash/kit-verify, không phải drift guard).
export function resolveKitDriftState(claude = baseClaudeHome()) {
  let sidecar
  try {
    sidecar = JSON.parse(readFileSync(join(claude, SIDECAR_REL), 'utf8'))
  } catch {
    return { mode: 'skip', reason: 'sidecar .kit-provides.json thiếu/malformed' }
  }
  const srcKitRoot = typeof sidecar?.srcKitRoot === 'string' ? sidecar.srcKitRoot : ''
  const sourceHash = typeof sidecar?.kitHash === 'string' ? sidecar.kitHash.trim() : ''
  if (!srcKitRoot || !sourceHash) {return { mode: 'skip', reason: 'sidecar thiếu srcKitRoot/kitHash' }}
  if (!existsSync(join(srcKitRoot, 'kit.json'))) {return { mode: 'skip', reason: `srcKitRoot không còn kit.json: ${srcKitRoot}` }}
  let markerText = ''
  try { markerText = readFileSync(join(claude, MARKER_NAME), 'utf8') } catch { /* chưa install xong lần nào */ }
  const markerHash = markerKitHash(markerText)
  if (!markerHash) {return { mode: 'drift', srcKitRoot, sourceHash, reason: 'marker thiếu hoặc không có hash' }}
  return markerHash === sourceHash
    ? { mode: 'noop', srcKitRoot, sourceHash }
    : { mode: 'drift', srcKitRoot, sourceHash, reason: `marker ${markerHash} ≠ nguồn ${sourceHash}` }
}

// Drift → gọi lại installer hiện có (installKit — idempotent, fail-loud nội bộ).
// root override cho test harness (không đụng home thật). Không bao giờ throw.
export async function runKitDriftDeploy({ root, log = () => {}, warn = () => {} } = {}) {
  const claude = root || baseClaudeHome()
  const state = resolveKitDriftState(claude)
  if (state.mode !== 'drift') {
    log(`kit-drift: ${state.mode}${state.reason ? ` — ${state.reason}` : ''}`)
    return { ok: true, mode: state.mode, reason: state.reason }
  }
  let installKit
  try {
    ;({ installKit } = await import(pathToFileURL(join(state.srcKitRoot, '..', 'lib', 'kit-install.mjs')).href))
  } catch (e) {
    warn(`kit-drift: re-deploy skip — không nạp được installer từ ${state.srcKitRoot}: ${e && e.message}`)
    return { ok: false, mode: 'drift', error: String(e && e.message || e) }
  }
  const stubOrca = { log: (m) => log(`kit-drift: ${m}`), host: { call: async () => {} } }
  try {
    // root có → truyền qua (test harness); không có → installKit tự baseClaudeHome
    // và chạy ĐẦY flow activate (multi-home skills + MCP merge như app activate).
    const okFlag = installKit(stubOrca, root ? { root } : {})
    if (!okFlag) {
      warn('kit-drift: re-deploy KHÔNG hoàn tất — kit.json nguồn lỗi validate hoặc copy fail (xem log guard:kit-manifest). Sửa kit rồi session kế tự deploy lại.')
      return { ok: false, mode: 'drift', error: 'installKit trả false' }
    }
    log('kit-drift: re-deploy xong — marker đã cập nhật')
    return { ok: true, mode: 'deployed', srcKitRoot: state.srcKitRoot }
  } catch (e) {
    warn(`kit-drift: re-deploy lỗi — ${e && e.message}`)
    return { ok: false, mode: 'drift', error: String(e && e.message || e) }
  }
}
