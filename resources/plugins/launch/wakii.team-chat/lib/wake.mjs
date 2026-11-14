// Wake Captain — CHỈ thủ công (CEO 11/11: gỡ auto-wake theo tin + supervisor
// respawn). Điểm vào duy nhất: 🔔 panel (main captainCmd).
// AUTONOMY slice 2 (spec 2026-11-13-autonomy-linear-pr.md mục 4): wakeRoomCaptain
// được gọi lại TỰ ĐỘNG từ poll loop (main.mjs autonomyPoll) — CHỈ khi room có
// settings autonomy enabled=true; toggle OFF → không đường nào gọi wake. In-flight
// set dưới đây vẫn chống spawn trùng cho cả 2 đường.
// Layer: cli-bin + bus + team-db ← wake (registry inject qua deps) — cấm import lên.
import { execFile as execFileCb } from 'node:child_process'
import { join } from 'node:path'
import { winBashBin, orcaBin } from './orca-cli-bin.mjs'
import { claudeRoot, resolveClaudePath } from './claude-root.mjs'
import { withTeamDb, upsertWorkerFull } from './team-db.mjs'

// Brief Captain floating — đi qua param `prompt` của agent.launchFloating
// (binding có composer-wait chờ agent ready tới 1 phút; KHÔNG send trần —
// bug CEO 1/11: prompt rơi vào shell trống khi claude boot chậm).
export function floatingCaptainBrief(room) {
  const cl = claudeRoot()
  return 'Bạn là CAPTAIN trực room #' + room + ' của Wakii team — terminal của bạn nằm trong Floating Workspace (không gắn worktree). HỢP ĐỒNG ĐẦY ĐỦ: ' + cl + '/agents/captain.md — đọc NGAY (CHAT STYLE · PHÂN CÔNG cứng · Verify-first · Cleanup-on-done · Commit hygiene cấm trailer AI · HEARTBEAT · DISPATCH=CÓ CHỨNG CỨ · JOURNAL · BẢN GHẾ 6 chỗ). Mọi trả lời PHẢI kèm --channel ' + room + '. Điều phối: ' + cl + '/bin/team-orch (feature-open/worker-start/gate-resolve/cleanup). Ngữ cảnh: ' + cl + '/bin/team-chat read --last 15 --channel ' + room + '. Journal: ' + cl + '/chat/notes/' + room + '.md. Xác nhận (ACK) bằng 1 tin team-chat vào room #' + room + ' rồi nằm chờ lệnh CEO.'
}

// In-flight set: check-AND-set trước launch, clear trong finally → 2 lệnh wake
// trùng nhau chỉ spawn 1.
// Room có worktree → team-captain-spawn (bin tự register); không → floating qua
// agent.launchFloating (op trả handle ngay, brief composer-wait fire-and-forget
// phía binding) rồi registerFloating: thiếu REG thì alive-check không thấy
// captain floating → panel 🔴 mãi + mỗi lần 🔔 spawn thêm 1 bản trùng.
export async function wakeRoomCaptain(room, deps = {}) {
  const {
    inFlight = new Set(),
    resolveWorktree = async () => '',
    launchFloating = async () => ({}),
    spawnWorktree = async () => {},
    registerFloating = async () => {},
    log = () => {},
  } = deps
  if (inFlight.has(room)) return null
  inFlight.add(room)
  try {
    const wt = await resolveWorktree(room)
    if (wt) {
      log('spawn worktree captain #' + room + ' → ' + wt)
      const s = await spawnWorktree(room, wt)
      return s && s.error ? { wt, error: s.error } : { wt }
    }
    log('room #' + room + ' không worktree → captain floating')
    const r = await launchFloating({ agent: 'claude', title: 'Captain #' + room, prompt: floatingCaptainBrief(room) })
    const terminalId = r && r.terminalId
    if (terminalId) {
      try { await registerFloating(terminalId, room) } catch (e) { log('register floating #' + room + ' lỗi: ' + ((e && e.message) || e)) }
    }
    return { floating: true, terminalId }
  } finally { inFlight.delete(room) }
}

// Env cho team-captain-spawn: CLI con resolve daemon qua ORCA_USER_DATA_PATH
// (runtime/metadata.ts) — plugin host dev chỉ có ORCA_APP_DATA (map của
// ORCA_DEV_USER_DATA_PATH, plugin-worker-env.ts) → thiếu nó thì alive-check +
// agent launch nối nhầm daemon PROD, thấy captain cũ "còn sống" → exit 0
// không spawn (bug 14/11). Prod không set biến nào → giữ default platform.
export function captainSpawnEnv(base = process.env) {
  const env = { ...base, ORCA_BIN: orcaBin() }
  if (!env.ORCA_USER_DATA_PATH && base.ORCA_APP_DATA) env.ORCA_USER_DATA_PATH = base.ORCA_APP_DATA
  return env
}

// Factory: wakeCaptainFor + các seam cục bộ. deps inject từ wiring main
// (resolveRoomWorktree từ registry, invalidateAliveCache phá cache pane mới).
export function createWake(orca, deps = {}) {
  const {
    resolveRoomWorktree = async () => '',
    invalidateAliveCache = () => {},
    execFile = execFileCb,
  } = deps
  // Resolve {} khi bin rc=0, { error } khi fail — nuốt lỗi ở đây thì 🔔 báo
  // "đã đánh thức" cho một captain không tồn tại.
  const spawnWorktreeCaptain = (room, wt) => new Promise((res) => {
    const spawnBin = resolveClaudePath(join('bin', 'team-captain-spawn'))
    execFile(winBashBin(), [spawnBin, '--room', room, '--repo', 'path:' + wt], { timeout: 120000, env: captainSpawnEnv() },
      (e, so, se) => res(e ? { error: (String(se || '').trim().split('\n').filter(Boolean).pop() || e.message || String(e)).slice(0, 200) } : {}))
  })
  const wakingRooms = new Set()
  const wakeCaptainFor = async (room) => {
    let r = null
    try {
      r = await wakeRoomCaptain(room, {
        inFlight: wakingRooms,
        resolveWorktree: resolveRoomWorktree,
        launchFloating: (params) => orca.host.call('agent.launchFloating', params),
        spawnWorktree: spawnWorktreeCaptain,
        registerFloating: (pane, r) => withTeamDb((db) => upsertWorkerFull(db, pane, {
          name: 'captain', worktree: '', task: '', run: '', repo: 'team', room: r, provider: 'claude', at: Date.now(),
        })),
        log: (...a) => orca.log('[wake] ' + a.join(' ')),
      })
    } catch (e) {
      // Không nuốt: lỗi wake phải hiện trong log — trước đây .catch(() => null)
      // giết cả trace, captain không spawn mà không ai thấy vì sao.
      orca.log('[wake] wake #' + room + ' lỗi: ' + ((e && e.message) || e))
      return null
    }
    if (r && r.error) orca.log('[wake] spawn #' + room + ' lỗi: ' + r.error)
    if (r) invalidateAliveCache()
    return r
  }
  return { wakeCaptainFor, spawnWorktreeCaptain, wakingRooms }
}
