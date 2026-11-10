// Captain Supervisor (CEO 3/11): captain tự phục hồi — không cần CEO đánh thức.
// 3 lớp chạy mỗi tick (throttle 30s cho respawn/heal, 10 phút cho heartbeat):
//   1. REGISTRATION HEALER: pane sống + title "CAPTAIN" nhưng mất REG → re-register
//   2. DEATH DETECTOR: room open + captain pane chết → auto-respawn + brief
//   3. HEARTBEAT PING: captain im >10 phút → gửi ping giữ session tươi
// + WATCHDOG (CEO 1/11): worker pane chết/im lặng không còn âm thầm.
// Layer: cli-bin + bus + wake ← supervisor — cấm import lên.
import { join } from 'node:path'
import { execFile as execFileCb } from 'node:child_process'
import { orcaBin, winBashBin } from './orca-cli-bin.mjs'
import { withTeamDb, withTeamDbVal, loadRoomsDb, loadWorkersDb, upsertWorkerFull, deleteWorker } from './team-db.mjs'
import { resolveClaudePath } from './claude-root.mjs'

// Mutation REG qua helper python (flock + atomic tmp+rename) — fix wipe-race:
// write chéo không khoá với bash writer mất hàng; DB mirror PER-PANE, không
// saveWorkersDb(prune=true) toàn cục (2 JS writer chéo cũng mất hàng kiểu cũ).
const regPy = () => resolveClaudePath(join('lib', 'workers-reg.py'))
const regPut = (pane, e) => {
  withTeamDb((db) => upsertWorkerFull(db, pane, e))
  return new Promise((res) => execFileCb('python3', [regPy(), 'put', pane, 'name=' + (e.name || ''), 'worktree=' + (e.worktree || ''),
    'task=' + (e.task || ''), 'run=' + (e.run || ''), 'repo=' + (e.repo || ''), 'room=' + (e.room || ''),
    'provider=' + (e.provider || ''), 'dispatch=' + (e.dispatch || '')], { timeout: 15000 }, () => res()))
}
const regPop = (pane) => {
  withTeamDb((db) => deleteWorker(db, pane))
  return new Promise((res) => execFileCb('python3', [regPy(), 'pop', pane], { timeout: 15000 }, () => res()))
}

export function createSupervisor(orca, deps = {}) {
  const {
    appendLine = async () => {},
    wakeCaptainFor = async () => null,
  } = deps

  // WATCHDOG (CEO 1/11): worker pane chết/im lặng không còn âm thầm — poller
  // so REG với terminal list + lastOutputAt, post tin ⚠️ vào room (mỗi sự kiện
  // 1 lần) và dọn REG chết. Best-effort: lỗi không được giết poller.
  const wdNotified = new Map() // paneHandle -> {kind, at}
  const wdMisses = new Map() // pane → tick vắng liên tiếp — 2 tick + tuổi ≥2' mới dọn
  const watchWorkers = async () => {
    try {
      const reg = withTeamDbVal(loadWorkersDb)
      if (!Object.keys(reg).length) return
      // FI-98: trước đây truyền bare `orcaBin` (function) vào execFileCb →
      // TypeError chết im trong best-effort catch — watchdog chưa bao giờ chạy.
      const cliBin = orcaBin()
      const listOut = await new Promise((res) => execFileCb(cliBin, ['terminal', 'list', '--json'], { timeout: 15000 }, (e, o) => res(e ? '' : o)))
      if (!listOut) return
      const terms = JSON.parse(listOut).result.terminals
      const byHandle = new Map(terms.map((t) => [t.handle, t]))
      // pane REG có thể dạng ngắn, handle list là UUID đầy đủ — so khớp prefix 2 chiều
      const handleMatch = (pane) => byHandle.get(pane) ||
        terms.find((t) => { const h = t.handle || ''; return h && (h.startsWith(pane) || pane.startsWith(h)) })
      const now = Date.now()
      for (const [pane, e] of Object.entries(reg)) {
        if (!pane.startsWith('term_') || !e || typeof e !== 'object') continue
        const room = e.room || ''
        const t = handleMatch(pane)
        const notify = (kind) => {
          const key = pane + ':' + kind
          const last = wdNotified.get(key)
          if (last && now - last < 30 * 60 * 1000) return
          wdNotified.set(key, now)
          appendLine({ from: 'system', role: 'system', channel: room,
            text: '⚠️ WATCHDOG: worker ' + (e.name || pane.slice(0, 14)) + ' ' + kind + ' (room #' + room + '). Captain: verify worktree worker này ngay — việc có thể đã xong chưa kịp báo DONE; dở thì respawn --background.' }).catch(() => {})
        }
        if (!t) {
          // Terminal list eventual-consistency: pane mới spawn chưa kịp hiện —
          // xoá ngay tick đầu là wipe nhầm entry sống (bug 10/11). 2 tick + tuổi.
          const miss = (wdMisses.get(pane) || 0) + 1
          wdMisses.set(pane, miss)
          if (miss < 2 || now - (e.at || 0) < 2 * 60 * 1000) continue
          wdMisses.delete(pane)
          notify('pane đã CHẾT')
          await regPop(pane)
          delete reg[pane]
          continue
        }
        wdMisses.delete(pane)
        const staleMs = now - (t.lastOutputAt || 0)
        if (staleMs > 15 * 60 * 1000 && e.name && e.name !== 'captain') notify('im lặng >15 phút')
      }
    } catch { /* watchdog best-effort */ }
  }

  let supervisorAt = 0
  const supervisorRespawned = new Map() // room → timestamp (anti-spam 5')
  const supervisorMisses = new Map() // pane → {n, at} — chết phải xác nhận 2 tick + REG > 5 phút mới xoá
  const captainSupervisor = async () => {
    try {
      // Throttle: chạy tối đa mỗi 30s (heartbeat riêng 10 phút)
      const now = Date.now()
      const isHeartbeatTick = now - supervisorAt > 10 * 60 * 1000
      if (!isHeartbeatTick && now - supervisorAt < 30000) return
      supervisorAt = now

      // Đọc registry + REG
      const rooms = withTeamDbVal(loadRoomsDb)
      if (!Object.keys(rooms).length) return
      const reg = withTeamDbVal(loadWorkersDb)

      // Terminal list — KHÔNG đặt tên `orcaBin` ở đây: đè function orcaBin() của
      // module làm Layer-2 respawn (orcaBin() env resolve) nổ TypeError chết im.
      const orcaCli = orcaBin()
      const listOut = await new Promise((res) => execFileCb(orcaCli, ['terminal', 'list', '--json'], { timeout: 15000 }, (e, o) => res(e ? '' : o)))
      if (!listOut) return
      const terms = JSON.parse(listOut).result.terminals
      const byHandle = new Map(terms.map((t) => [t.handle, t]))
      // pane REG có thể dạng ngắn, handle list là UUID đầy đủ — so khớp prefix 2 chiều
      const handleMatch = (pane) => byHandle.get(pane) ||
        terms.find((t) => { const h = t.handle || ''; return h && (h.startsWith(pane) || pane.startsWith(h)) })
      // REG pane ngắn + handle list full UUID là CÙNG terminal — chặn re-register trùng
      const regHasHandle = (handle) => Object.keys(reg).some((p) =>
        p === handle || (p.startsWith('term_') && (handle.startsWith(p) || p.startsWith(handle))))

      const actions = []

      for (const [roomId, roomEntry] of Object.entries(rooms)) {
        if (!roomEntry || roomEntry.status !== 'open') continue
        const wt = roomEntry.worktree || ''

        // Tìm captain hiện tại trong REG
        let capPane = ''
        let capEntry = null
        for (const [pane, e] of Object.entries(reg)) {
          if (e && e.name === 'captain' && e.room === roomId) {
            capPane = pane
            capEntry = e
            break
          }
        }

        if (capPane && handleMatch(capPane)) {
          supervisorMisses.delete(capPane)
        }

        // LAYER 1: REGISTRATION HEALER — chết phải xác nhận 2 tick liên tiếp
        // ĐÚNG độ tuổi REG > 5 phút. Terminal list eventual-consistency: captain
        // mới spawn chưa kịp xuất hiện là bị bỏ nhầm → churn orphan captain.
        if (capPane && !handleMatch(capPane)) {
          const miss = supervisorMisses.get(capPane) || { n: 0 }
          miss.n++
          miss.at = miss.at || now
          supervisorMisses.set(capPane, miss)
          const regAge = now - (capEntry.at || 0)
          if (miss.n < 2 || regAge < 5 * 60 * 1000) {
            continue
          }
          regPop(capPane)
          delete reg[capPane]
          supervisorMisses.delete(capPane)
          capPane = ''
          capEntry = null
          actions.push('heal: xoá REG chết cho #' + roomId + ' (xác nhận ' + miss.n + ' tick, tuổi ' + Math.round(regAge / 60000) + ' phút)')
        }

        // Re-register: ưu tiên handle có worktreePath khớp room worktree;
        // title-match chỉ là fallback cho room floating (không có worktree để so).
        if (!capPane) {
          const normWt = wt.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
          for (const [handle, t] of byHandle) {
            if (reg[handle] || regHasHandle(handle)) continue
            const tPath = String(t.worktreePath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
            const title = String(t.title || '').toLowerCase()
            const wtMatch = normWt !== '' && tPath === normWt
            // Khớp nguyên roomId — phân đoạn đầu là tên repo, khớp lỏng sẽ nhận
            // captain của room khác cùng repo (bug 8/11).
            const titleMatch = title.includes('captain') && title.includes(roomId.toLowerCase())
            if (!wtMatch && !titleMatch) continue
            reg[handle] = { name: 'captain', worktree: wt, task: '', run: '', repo: roomEntry.repo || '', room: roomId, at: Date.now() }
            regPut(handle, reg[handle])
            supervisorMisses.delete(handle)
            capPane = handle
            actions.push('heal: re-register ' + handle.slice(0, 14) + ' → captain #' + roomId)
            break
          }
        }

        // LAYER 2: DEATH DETECTOR — ADOPT orphan trước, spawn là giải pháp cuối
        if (!capPane && wt) {
          const normWt = wt.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
          for (const [handle, t] of byHandle) {
            if (reg[handle] || regHasHandle(handle)) continue
            const tPath = String(t.worktreePath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
            if (tPath !== normWt) continue
            if (!String(t.title || '').toLowerCase().includes('claude')) continue
            reg[handle] = { name: 'captain', worktree: wt, task: '', run: '', repo: roomEntry.repo || '', room: roomId, at: Date.now() }
            regPut(handle, reg[handle])
            supervisorMisses.delete(handle)
            capPane = handle
            actions.push('adopt: orphan ' + handle.slice(0, 14) + ' → captain #' + roomId)
            break
          }
        }
        if (!capPane && !wt) {
          // Room không worktree → Captain floating: respawn qua agent.launchFloating
          // (nhánh này thiếu thì Captain floating chết không bao giờ tự hồi).
          const lastRespawn = supervisorRespawned.get(roomId)
          if (lastRespawn && now - lastRespawn < 5 * 60 * 1000) continue
          supervisorRespawned.set(roomId, now)
          actions.push('respawn: captain #' + roomId + ' chết → floating')
          void wakeCaptainFor(roomId).catch(() => {})
          appendLine({ from: 'system', role: 'system', channel: roomId,
            text: '🔄 Captain Supervisor: captain room không worktree đã chết — tự spawn lại trong Floating Workspace. Journal + chat history đảm bảo không mất ngữ cảnh.' }).catch(() => {})
        }
        if (!capPane && wt) {
          // Anti-spam: không respawn lại nếu vừa respawn <5 phút
          const lastRespawn = supervisorRespawned.get(roomId)
          if (lastRespawn && now - lastRespawn < 5 * 60 * 1000) continue

          supervisorRespawned.set(roomId, now)
          actions.push('respawn: captain #' + roomId + ' chết → tự spawn')
          try {
            // team-captain-spawn tự resolve provider → TUI id (AGENT=provider, hết
            // 'Unknown TUI agent'); spawn fail (rc≠0) = callback log, KHÔNG throw tick.
            const spawnBin = resolveClaudePath(join('bin', 'team-captain-spawn'))
            orca.log('[captain-supervisor] spawnBin=' + spawnBin)
            execFileCb(winBashBin(), [spawnBin, '--room', roomId, '--repo', 'path:' + wt],
              { timeout: 120000, env: { ...process.env, ORCA_BIN: orcaBin() } },
              (e, so, se) => { try { orca.log('[captain-supervisor] spawn #' + roomId + ' rc=' + (e && e.code || 0) + ' out=' + String(so).slice(0, 100) + ' err=' + String(se).slice(0, 100)) } catch { /* log best-effort */ } })
            // Post tin hệ thống
            appendLine({ from: 'system', role: 'system', channel: roomId,
              text: '🔄 Captain Supervisor: captain pane đã chết — tự khởi động lại (worktree ' + wt + '). Journal + chat history đảm bảo không mất ngữ cảnh.' }).catch(() => {})
          } catch (spawnErr) {
            // respawn lỗi đồng bộ (resolve path/bash bin) — nhả ra log, tick tiếp tục,
            // anti-spam 5' tự retry (xóa mark để tick sau spawn lại ngay)
            supervisorRespawned.delete(roomId)
            orca.log('[captain-supervisor] spawn #' + roomId + ' lỗi đồng bộ: ' + ((spawnErr && spawnErr.message) || spawnErr))
          }
        }

        // LAYER 3: HEARTBEAT PING — captain im >10 phút
        if (isHeartbeatTick && capPane) {
          const t = handleMatch(capPane)
          if (!t) continue  // pane không trong list — LAYER 1 lo miss-count, không ping
          const lastOut = t.lastOutputAt || 0
          if (now - lastOut > 10 * 60 * 1000) {
            // FI-98: trước đây truyền bare `orcaBin` (function) → ping chết im.
            execFileCb(orcaCli, ['terminal', 'send', '--terminal', capPane, '--text',
              '[heartbeat] Captain còn đó không? Trả lời ngắn 1 tin team-chat vào room này.', '--enter'],
              { timeout: 15000 }, () => {})
            actions.push('ping: captain #' + roomId + ' im >10 phút')
          }
        }
      }

      if (actions.length > 0) {
        orca.log('[captain-supervisor] ' + actions.join(' | '))
      }
    } catch (e) {
      try { orca.log('[captain-supervisor] lỗi: ' + (e && e.message || e)) } catch { /* */ }
    }
  }

  return { captainSupervisor, watchWorkers }
}
