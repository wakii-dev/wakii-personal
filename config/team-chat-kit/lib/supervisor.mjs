// Captain Supervisor (CEO 3/11 · gỡ respawn 11/11): KHÔNG tự spawn captain —
// captain chết thì nằm offline, wake là thao tác thủ công (🔔 panel /
// team-captain-spawn). Mỗi tick (throttle 30s cho heal, 10 phút cho heartbeat):
//   1. REGISTRATION HEALER: pane sống + title "CAPTAIN" nhưng mất REG → re-register
//   2. ADOPT: terminal claude mồ côi đúng worktree room → nhận làm captain
//   3. HEARTBEAT PING: captain im >10 phút → gửi ping giữ session tươi
// + WATCHDOG (CEO 1/11): worker pane chết/im lặng không còn âm thầm.
// Layer: cli-bin + bus ← supervisor — cấm import lên.
import { join } from 'node:path'
import { execFile as execFileCb } from 'node:child_process'
import { orcaBin, orcaCliEnv } from './orca-cli-bin.mjs'
import { withTeamDb, withTeamDbVal, loadRoomsDb, loadWorkersDb, upsertWorkerFull, deleteWorker, upsertCaptainRow } from './team-db.mjs'
import { resolveClaudePath } from './claude-root.mjs'

// Mutation REG qua helper python (flock + atomic tmp+rename) — fix wipe-race:
// write chéo không khoá với bash writer mất hàng; DB mirror PER-PANE, không
// saveWorkersDb(prune=true) toàn cục (2 JS writer chéo cũng mất hàng kiểu cũ).
const regPy = () => resolveClaudePath(join('lib', 'workers-reg.py'))
const regPut = (pane, e) => {
  withTeamDb((db) => upsertWorkerFull(db, pane, e))
  return new Promise((res) => execFileCb('python3', [regPy(), 'put', pane, `name=${  e.name || ''}`, `worktree=${  e.worktree || ''}`,
    `task=${  e.task || ''}`, `run=${  e.run || ''}`, `repo=${  e.repo || ''}`, `room=${  e.room || ''}`,
    `provider=${  e.provider || ''}`, `dispatch=${  e.dispatch || ''}`], { timeout: 15000 }, () => res()))
}
const regPop = (pane) => {
  withTeamDb((db) => deleteWorker(db, pane))
  return new Promise((res) => execFileCb('python3', [regPy(), 'pop', pane], { timeout: 15000 }, () => res()))
}

// HOI-59 HOST-SEAM: captain reg (heal + adopt) PHẢI qua upsertCaptainRow —
// guardPaneRoomFlip chặn pane live trực room khác bị flip (ghost row tái sinh
// ended_at=NULL khi CEO select worktree); {ok:false} → KHÔNG ghi, skip.
// DB hỏng → fail-open {ok:true} giữ hành vi cũ (regPut python cũng sẽ fail).
const regCaptainGuarded = (handle, roomId, wt) => {
  const g = withTeamDbVal((db) => upsertCaptainRow(db, handle, roomId, wt), { ok: true })
  if (!g || !g.ok) {return false}
  return true
}

export function createSupervisor(orca, deps = {}) {
  const {
    appendLine = async () => {},
  } = deps

  // WATCHDOG (CEO 1/11): worker pane chết/im lặng không còn âm thầm — poller
  // so REG với terminal list + lastOutputAt, post tin ⚠️ vào room (mỗi sự kiện
  // 1 lần) và dọn REG chết. Best-effort: lỗi không được giết poller.
  const wdNotified = new Map() // paneHandle -> {kind, at}
  const wdMisses = new Map() // pane → {n, firstAt} — vắng liên tiếp; chỉ xác nhận chết khi ≥4 tick HOẶC 2 lần đọc cách ≥60s
  const watchWorkers = async () => {
    try {
      const reg = withTeamDbVal(loadWorkersDb)
      if (!Object.keys(reg).length) {return}
      // FI-98: trước đây truyền bare `orcaBin` (function) vào execFileCb →
      // TypeError chết im trong best-effort catch — watchdog chưa bao giờ chạy.
      const cliBin = orcaBin()
      const listOut = await new Promise((res) => execFileCb(cliBin, ['terminal', 'list', '--json'], { timeout: 15000, env: orcaCliEnv() }, (e, o) => res(e ? '' : o)))
      if (!listOut) {return}
      const terms = JSON.parse(listOut).result.terminals
      const byHandle = new Map(terms.map((t) => [t.handle, t]))
      // pane REG có thể dạng ngắn, handle list là UUID đầy đủ — so khớp prefix 2 chiều
      const handleMatch = (pane) => byHandle.get(pane) ||
        terms.find((t) => { const h = t.handle || ''; return h && (h.startsWith(pane) || pane.startsWith(h)) })
      const now = Date.now()
      for (const [pane, e] of Object.entries(reg)) {
        if (!pane.startsWith('term_') || !e || typeof e !== 'object') {continue}
        const room = e.room || ''
        const t = handleMatch(pane)
        // Tên 'worker' là default spawn thiếu --name — đính handle để CEO định danh
        const who = (!e.name || e.name === 'worker')
          ? `${e.name || 'worker'  } (${  pane  })`
          : (e.name || pane.slice(0, 14))
        const notify = (kind) => {
          const key = `${pane  }:${  kind}`
          const last = wdNotified.get(key)
          if (last && now - last < 30 * 60 * 1000) {return}
          wdNotified.set(key, now)
          appendLine({ from: 'system', role: 'system', channel: room,
            text: `⚠️ WATCHDOG: worker ${  who  } ${  kind  } (room #${  room  }). Captain: verify worktree worker này ngay — việc có thể đã xong chưa kịp báo DONE; dở thì respawn --background.` }).catch(() => {})
        }
        if (!t) {
          // 2 mẫu báo sai 12/11: orca terminal list hiccup (handle stale, list rỗng
          // tạm thời) — 2 tick miss là báo oan pane ĐANG SỐNG. Chỉ tin khi miss ≥4
          // tick liên tiếp HOẶC 2 lần đọc cách nhau ≥60s vẫn vắng. regPop chỉ khi
          // xác nhận chết thật — nghi chỉ giữ tracking, không xoá entry sống.
          const miss = wdMisses.get(pane) || { n: 0, firstAt: 0 }
          miss.n++
          miss.firstAt = miss.firstAt || now
          wdMisses.set(pane, miss)
          const confirmed = miss.n >= 4 || (miss.n >= 2 && now - miss.firstAt >= 60 * 1000)
          if (!confirmed) {continue}
          wdMisses.delete(pane)
          notify('pane đã CHẾT')
          await regPop(pane)
          delete reg[pane]
          continue
        }
        wdMisses.delete(pane)
        // Entry thiếu lastOutputAt (field chưa có) → staleMs không đáng tin —
        // bỏ qua, không alarm im lặng nhầm (bug 12/11 mẫu 2).
        const lastOut = t.lastOutputAt
        if (typeof lastOut !== 'number' || !lastOut) {continue}
        const staleMs = now - lastOut
        if (staleMs > 15 * 60 * 1000 && e.name && e.name !== 'captain') {notify('im lặng >15 phút')}
      }
    } catch { /* watchdog best-effort */ }
  }

  let supervisorAt = 0
  const supervisorMisses = new Map() // pane → {n, at} — chết phải xác nhận 2 tick + REG > 5 phút mới xoá
  const captainSupervisor = async () => {
    try {
      // Throttle: chạy tối đa mỗi 30s (heartbeat riêng 10 phút)
      const now = Date.now()
      const isHeartbeatTick = now - supervisorAt > 10 * 60 * 1000
      if (!isHeartbeatTick && now - supervisorAt < 30000) {return}
      supervisorAt = now

      // Đọc registry + REG
      const rooms = withTeamDbVal(loadRoomsDb)
      if (!Object.keys(rooms).length) {return}
      const reg = withTeamDbVal(loadWorkersDb)

      // Terminal list — KHÔNG đặt tên `orcaBin` ở đây: đè function orcaBin() của
      // module làm Layer-2 respawn (orcaBin() env resolve) nổ TypeError chết im.
      const orcaCli = orcaBin()
      const listOut = await new Promise((res) => execFileCb(orcaCli, ['terminal', 'list', '--json'], { timeout: 15000, env: orcaCliEnv() }, (e, o) => res(e ? '' : o)))
      if (!listOut) {return}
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
        if (!roomEntry || roomEntry.status !== 'open') {continue}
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
          actions.push(`heal: xoá REG chết cho #${  roomId  } (xác nhận ${  miss.n  } tick, tuổi ${  Math.round(regAge / 60000)  } phút)`)
        }

        // Re-register: ưu tiên handle có worktreePath khớp room worktree;
        // title-match chỉ là fallback cho room floating (không có worktree để so).
        if (!capPane) {
          const normWt = wt.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
          for (const [handle, t] of byHandle) {
            if (reg[handle] || regHasHandle(handle)) {continue}
            const tPath = String(t.worktreePath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
            const title = String(t.title || '').toLowerCase()
            const wtMatch = normWt !== '' && tPath === normWt
            // Khớp nguyên roomId — phân đoạn đầu là tên repo, khớp lỏng sẽ nhận
            // captain của room khác cùng repo (bug 8/11).
            const titleMatch = title.includes('captain') && title.includes(roomId.toLowerCase())
            if (!wtMatch && !titleMatch) {continue}
            if (!regCaptainGuarded(handle, roomId, wt)) { actions.push(`skip: heal chặn flip ${  handle.slice(0, 14)  } (live room khác)`); continue }
            reg[handle] = { name: 'captain', worktree: wt, task: '', run: '', repo: roomEntry.repo || '', room: roomId, at: Date.now() }
            regPut(handle, reg[handle])
            supervisorMisses.delete(handle)
            capPane = handle
            actions.push(`heal: re-register ${  handle.slice(0, 14)  } → captain #${  roomId}`)
            break
          }
        }

        // LAYER 2: ADOPT orphan — chỉ nhận terminal đang sống, không spawn mới
        if (!capPane && wt) {
          const normWt = wt.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
          for (const [handle, t] of byHandle) {
            if (reg[handle] || regHasHandle(handle)) {continue}
            const tPath = String(t.worktreePath || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
            if (tPath !== normWt) {continue}
            if (!String(t.title || '').toLowerCase().includes('claude')) {continue}
            if (!regCaptainGuarded(handle, roomId, wt)) { actions.push(`skip: adopt chặn flip ${  handle.slice(0, 14)  } (live room khác)`); continue }
            reg[handle] = { name: 'captain', worktree: wt, task: '', run: '', repo: roomEntry.repo || '', room: roomId, at: Date.now() }
            regPut(handle, reg[handle])
            supervisorMisses.delete(handle)
            capPane = handle
            actions.push(`adopt: orphan ${  handle.slice(0, 14)  } → captain #${  roomId}`)
            break
          }
        }
        // Room không captain sống → để nguyên: panel hiện 🔴 qua slot
        // team.chat.captain, CEO tự wake bằng 🔔.

        // LAYER 3: HEARTBEAT PING — captain im >10 phút
        if (isHeartbeatTick && capPane) {
          const t = handleMatch(capPane)
          if (!t) {continue}  // pane không trong list — LAYER 1 lo miss-count, không ping
          const lastOut = t.lastOutputAt || 0
          if (now - lastOut > 10 * 60 * 1000) {
            // FI-98: trước đây truyền bare `orcaBin` (function) → ping chết im.
            execFileCb(orcaCli, ['terminal', 'send', '--terminal', capPane, '--text',
              '[heartbeat] Captain còn đó không? Trả lời ngắn 1 tin team-chat vào room này.', '--enter'],
              { timeout: 15000, env: orcaCliEnv() }, () => {})
            actions.push(`ping: captain #${  roomId  } im >10 phút`)
          }
        }
      }

      if (actions.length > 0) {
        orca.log(`[captain-supervisor] ${  actions.join(' | ')}`)
      }
    } catch (e) {
      try { orca.log(`[captain-supervisor] lỗi: ${  e && e.message || e}`) } catch { /* */ }
    }
  }

  return { captainSupervisor, watchWorkers }
}
