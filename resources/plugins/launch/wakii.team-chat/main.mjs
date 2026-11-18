// Wakii Team Chat — plugin worker entry (pluginApi 1).
//
// Runs inside the out-of-process plugin worker (plain Node, no Electron).
// The default export receives the `orca` API: command registration + the
// capability-gated host API.
//
// Panel bridge (wakii fork 31/10): panels may call storage.get/storage.set
// (plugin-private store, session-bound to this plugin) plus
// workspace.readContext/notifications.show. Chat flow: panel writes
// 'team.chat.send' single-slot → poller below appends to the JSONL bus and
// refreshes 'team.chat.tail' (500 tin cuối) mỗi 2s cho panel poll.
// CLI bins (team-chat/team-orch/…) append thẳng bus — một nguồn sự thật.

// Các phần domain đã tách sang lib/ (FI-98 SF-D): activate dưới đây chỉ còn
// wiring + tick poller. Exports cũ được re-export giữ tương thích tests +
// kit-rehash-check (import computeKitHash từ main.mjs).
import { execFile as execFileCb } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, mkdir, stat, realpath } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { orcaBin, orcaCliEnv, winBashBin } from './lib/orca-cli-bin.mjs'
import { homeDir, chatDir, appendLine as busAppendLine, normalizeChannel } from './lib/bus.mjs'
import { readTailFromDb, readOlderFromDb } from './lib/team-db-message-pages.mjs'
import { claudeRoot, resolveClaudePath } from './lib/claude-root.mjs'
import { linearState } from './kit/lib/linear-state.mjs'
import { parseMindmap } from './kit/lib/mindmap-parse.mjs'
import { createRegistry } from './lib/registry.mjs'
import { withTeamDb, withTeamDbVal, loadRoomsDb, saveRoomsDb, loadWorkersDb, saveWorkersDb, deleteRoomMessages, ensureRoom, insertMessage, setTeamDbLogger, defaultDbPath, insertTicket, listActiveTickets, listQueuedUnclaimedTickets, stopActiveTickets, claimTicketNotified, claimRoomPolicyPosted, claimTicketStateNotified, listTicketsByStates, recentPollMessages, searchMessages, claimRewakeBatch,
  savePendingAnnounce, listPendingAnnounces, clearPendingAnnounce, archiveDoneTickets,
  bumpCronRespawn, readCronRespawnAt,
  guardPaneRoomFlip, upsertCaptainRow, cleanupGhostCaptainRows, releaseCaptainRows } from './lib/team-db.mjs'
// HOI-71 snooze + nhắc việc — push do tick chạy (đặt/cancel là của lane captain).
import { dueSnoozes, shouldPushSnooze, claimSnoozeFired, releaseSnoozeFired, snoozeCancel } from './lib/snooze.mjs'
import { createWake, captainSpawnEnv } from './lib/wake.mjs'
import { buildSessionReport, maybePostSessionReport } from './lib/session-report.mjs' // HOI-53 mục 3
import { selectSweepRooms, sweepWorktrees } from './lib/worktree-sweep.mjs' // HOI-53 mục 1
import { readAutonomySettings, writeAutonomySettings } from './lib/autonomy-settings.mjs'
import { loadAutonomySets, saveAutonomySets, freshWakeRooms } from './lib/autonomy-persist.mjs'
import { createAutonomyPoll } from './lib/autonomy-poll.mjs'
import { createTicketNotifier, createPendingAnnouncer } from './lib/autonomy-notify.mjs'
import { createHealthPing } from './lib/autonomy-health.mjs' // HOI-44 phần 1
import { createCommitmentTracker } from './lib/autonomy-commit.mjs' // HOI-44 phần 2
import { createCaptainReprompt } from './lib/captain-reprompt.mjs'
import { createAutonomyCronLoop, resolveClaudeBin, buildCronSpawnCommand, clearInFlightIfOwner, shouldBumpRespawn } from './lib/autonomy-cron-loop.mjs'
import { createWatchdog, mergeOrchestrationWorkers } from './lib/watchdog.mjs'
import { createCaptainRespawn, encodeCwdProject } from './lib/captain-respawn.mjs'
import { briefingDue, collectBriefing, renderBriefing } from './lib/briefing.mjs'
import { createLinearSource, catalogStatesAsNames, normalizeCatalog } from './lib/task-source/linear.mjs'
import { autonomyPolicyText, ticketRoomMessage, autonomyBriefRules, isKillSwitchMessage } from './lib/autonomy-captain.mjs'
import { projectTechBlock } from './lib/project-tech.mjs'
import { ceoProfileBlock } from './lib/autonomy-ceo-profile.mjs'
import { pollPrStates, buildPrCommentText, buildMergeAuditText, prGateDecision, buildPrReadyText, blockTicketForPr } from './lib/autonomy-pr.mjs'
import { syncLinearTicketState, buildLinearDoneComment } from './lib/linear-state.mjs'
import { createSupervisor } from './lib/supervisor.mjs'
import { createRouter } from './lib/router.mjs'
import { setKitGuardLogger } from './lib/kit-bins.mjs'
import { installKit } from './lib/kit-install.mjs'

// HOI-57 seam 2 — appendLine seam chính: tin CỦA NGƯỜI (owner/captain/worker)
// vào room bump kv respawn 'team.chat.autonomy.cron.respawn.<room>' → cron
// đang ngủ sau disband được đánh thức ở tick kế qua readRespawnBumpAt. Tin
// system KHÔNG bump (P1 review): system tự sinh từ cron/poll — bump cho hệ
// tạo cycle disband→fetch→🔄→bump→thức→disband vô hạn. Bump fail-soft — kv
// lỗi không chặn append tin.
const appendLine = async (msg) => {
  const r = await busAppendLine(msg)
  if (shouldBumpRespawn(msg)) {
    try { withTeamDb((db) => bumpCronRespawn(db, normalizeChannel(msg.channel))) }
    catch (e) { orca.log('[autonomy-cron] bump respawn lỗi: ' + ((e && e.message) || e)) }
  }
  return r
}

// Slot consume 'team.chat.send' tách khỏi activate để test được (kit/tests/
// owner-single-insert.test.mjs). Debounce (CEO 12/11 "dùng debounce"): tin
// trùng room+from+text trong cửa sổ 3s bị bỏ qua (không insert, slot vẫn
// clear) — double-Enter/panel repost có `at` khác không còn ghi ×2.
// Allowlist passthrough room-status (CEO duyệt mục 2 — thay passthrough từng
// field): mỗi nguồn là file cấu hình có placeholder {room}, field object trong
// nguồn được merge thẳng vào slot team.chat.roomStatus — chip panel mới không
// phải sửa main.mjs. Mặc định đăng ký sẵn room-info/<room>.json field release;
// override runtime: file room-status-allowlist.json trong chatDir (đọc 1 lần
// mỗi tick). Helper thuần để test.
export const ROOM_STATUS_ALLOWLIST_DEFAULT = {
  passthrough: [{ file: 'room-info/{room}.json', fields: ['release'] }],
}

export function roomStatusPassthrough(allowlist, room, readRaw, baseDir) {
  const out = {}
  for (const s of (allowlist && allowlist.passthrough) || []) {
    const rel = String(s.file).replaceAll('{room}', room)
    const raw = readRaw(baseDir ? join(baseDir, rel) : rel)
    if (raw == null) continue
    let info
    try { info = JSON.parse(raw) } catch { continue }
    for (const f of s.fields || []) {
      const v = info && info[f]
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) out[f] = v
    }
  }
  return Object.keys(out).length ? out : null
}

// Header countdown poll (CEO 14/11): field autonomy trong slot team.chat.roomStatus
// bổ sung lastPollAt (ms epoch lần fetch cuối — autonomy-poll throttle toàn cục).
// Helper thuần để test (tests/panel-header-autonomy-tests.mjs). Không có gì để
// publish (không passthrough, chưa từng poll) → null — panel countdown hiện '—'.
// Fix bug nền (CEO 14/11): settings truyền vào (đọc storage per room) → attach
// field NGAY cả khi chưa poll (lastPollAt=0) — shape {enabled, scopeCount};
// chip/countdown hiển thị đúng từ lúc bật, không đợi poll đầu.
// HOI-21 slice 3+4 (drill-down + rate-limit): tham số 4 (optional) `extras` —
// {tickets, polls, rateLimit} đính kèm field khi có dữ liệu thật; thiếu/đối rỗng
// → KHÔNG attach (shape 3-arg cũ giữ nguyên, không chữ undefined xuống panel).
export function autonomyFieldWithLastPoll(passAutonomy, lastPollAt, settings, extras) {
  const base = passAutonomy && typeof passAutonomy === 'object' && !Array.isArray(passAutonomy) ? passAutonomy : {}
  const s = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : null
  const x = extras && typeof extras === 'object' && !Array.isArray(extras) ? extras : null
  const tickets = x && Array.isArray(x.tickets) && x.tickets.length ? x.tickets : null
  const polls = x && Array.isArray(x.polls) && x.polls.length ? x.polls : null
  const rl = x && x.rateLimit && typeof x.rateLimit === 'object' && Number(x.rateLimit.count) > 0
    ? { count: Number(x.rateLimit.count), lastAt: Number(x.rateLimit.lastAt) || 0 } : null
  if (!s) {
    if (typeof lastPollAt === 'number' && lastPollAt > 0) return { ...base, lastPollAt, ...(tickets ? { tickets } : {}), ...(polls ? { polls } : {}), ...(rl ? { rateLimit: rl } : {}) }
    const out2 = { ...base, ...(tickets ? { tickets } : {}), ...(polls ? { polls } : {}), ...(rl ? { rateLimit: rl } : {}) }
    return Object.keys(out2).length ? out2 : null
  }
  const out = { ...base, enabled: s.enabled === true, scopeCount: Array.isArray(s.taskSource && s.taskSource.stateIds) ? s.taskSource.stateIds.length : 0 }
  if (typeof lastPollAt === 'number' && lastPollAt > 0) out.lastPollAt = lastPollAt
  if (tickets) out.tickets = tickets
  if (polls) out.polls = polls
  if (rl) out.rateLimit = rl
  return out
}

export function createOwnerSendGate({ dupWindowMs = 3000 } = {}) {
  let lastSendAt = 0
  let lastInsert = null // { room, from, text, at }
  return async function consumeOwnerSlot(orca) {
    const stored = await orca.host.call('storage.get', { key: 'team.chat.send' })
    const req = stored?.value?.value !== undefined ? stored.value.value : stored?.value
    if (req && typeof req === 'object' && typeof req.at === 'number' && req.at !== lastSendAt
        && typeof req.text === 'string' && req.text.trim()) {
      lastSendAt = req.at
      // DB-only cutover (CEO 10/11): tin panel ghi DB duy nhất ở đây — bỏ
      // appendLine (cũng ghi appendMessageDb) vì mỗi tin bị INSERT 2 lần.
      const ch = normalizeChannel(req.channel).slice(0, 32).replace(/-+$/, '')
      const from = String(req.from || 'owner')
      const dup = lastInsert && lastInsert.room === ch && lastInsert.from === from
        && lastInsert.text === req.text && Math.abs(req.at - lastInsert.at) <= dupWindowMs
      if (!dup) {
        withTeamDb((db) => {
          ensureRoom(db, ch)
          insertMessage(db, { room: ch, from, role: req.role || 'owner', text: req.text, at: req.at })
        })
        lastInsert = { room: ch, from, text: req.text, at: req.at }
      }
      await orca.host.call('storage.set', { key: 'team.chat.send', value: null }).catch(() => {})
    }
  }
}

export default function activate(orca) {
  setKitGuardLogger((line) => orca.log(line))
  installKit(orca)

  // ── Commands (manifest declares team.chat / team.doctor) ────────────────
  // Command invoke là trigger đánh thức worker này (worker lazy-start);
  // activate() mới là nơi poller chat sống. Không có action declarative
  // "open panel" nên team.chat báo qua notification + trả trạng thái bus.
  // Auto-activate on workspace.changed (Wakii 3/11: plugin lazy-start means
  // every app restart requires manually opening the panel; subscribing to
  // workspace.changed ensures the plugin host activates this worker when the
  // app restores workspaces on startup, keeping chat + captain supervisor alive.)
  try {
    if (orca.events && typeof orca.events.on === 'function') {
      orca.events.on('workspace.changed', () => {
        orca.log('[team-chat] workspace.changed event received')
        resetProjectsThrottle() // publish focus mới ngay — panel auto-follow được trong tick đầu
        lastRoomsSyncAt = 0 // worktree mới chọn được sync room ngay, không chờ 60s
        void tick()
      })
    }
  } catch { /* events API optional */ }

  orca.commands.register('panelWake', async () => ({ ok: true }))
  orca.commands.register('team.chat', async () => {
    const tail = readTailFromDb().slice(-5)
    await orca.host.call('notifications.show', {
      title: 'Wakii Team Chat',
      body: `Chat bus đang chạy — mở panel Team Chat ở sidebar phải. ${tail.length} tin mới nhất trên bus.`
    })
    return { ok: true, recent: tail.length }
  })
  orca.commands.register('team.doctor', async () => {
    await orca.host.call('notifications.show', {
      title: 'Wakii Team Doctor',
      body: 'Chạy `story-doctor` trong terminal để kiểm tra toolbox (kit bins + guards).'
    })
    return { ok: true }
  })
  // Room từ worktree CÓ SẴN (khác action 'create' tự tạo worktree mới):
  // menu worktree của app gọi qua plugins:invokeCommand. Captain spawn BOUND
  // trên worktree đó — giữ ruling 1 room = 1 worktree = 1 captain.
  orca.commands.register('team.createRoom', async (args) => {
    const a = args && typeof args === 'object' ? args : {}
    const wtRaw = String(a.worktree || '').trim()
    if (!wtRaw) throw new Error('thiếu args.worktree (đường dẫn worktree)')
    let wt = wtRaw.replace(/\\/g, '/')
    try { wt = (await realpath(wtRaw)).replace(/\\/g, '/') } catch { /* path chưa tồn tại — giữ nguyên */ }
    const rawName = String(a.name || wt.split('/').filter(Boolean).pop() || '')
    const room = String(rawName).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(room)) throw new Error('tên room không hợp lệ (sau chuẩn hoá: "' + room + '")')
    await mkdir(chatDir, { recursive: true })
    let rooms = await loadRooms()
    const normWt = (p) => String(p || '').replace(/\\/g, '/').toLowerCase()
    if (rooms[room] && rooms[room].status !== 'deleted') {
      if (normWt(rooms[room].worktree) === normWt(wt)) {
        return { ok: true, room, worktree: wt, existing: true }
      }
      throw new Error('room #' + room + ' đã tồn tại')
    }
    const taken = Object.entries(rooms).find(([r, m]) => r !== room && m && m.status !== 'deleted' && normWt(m.worktree) === normWt(wt))
    if (taken) throw new Error('worktree đã thuộc room #' + taken[0] + ' — hãy dùng room đó hoặc xoá room cũ trước khi tạo room mới')
    rooms[room] = { feature: room, repo: '', worktree: wt, status: 'open', createdAt: Date.now() }
    await saveRooms(rooms)
    lastTailLen = -1 // ép publish tabs mới
    appendLine({ from: 'captain', role: 'captain', channel: room,
      text: '🏁 Room #' + room + ' mở từ worktree ' + wt + ' — đang gọi captain…' }).catch(() => {})
    const spawnBin = resolveClaudePath(join('bin', 'team-captain-spawn'))
    execFileCb(winBashBin(), [spawnBin, '--room', room, '--repo', 'path:' + wt], { timeout: 120000, env: captainSpawnEnv() }, (e) => {
      if (e) orca.log('[wake] spawn captain #' + room + ' lỗi: ' + ((e && e.message) || e))
    })
    return { ok: true, room, worktree: wt }
  })
  // Pre-check cho menu app: room mở + worktree bind (nguồn DB).
  orca.commands.register('team.rooms', async () => {
    const rooms = await loadRooms()
    return Object.entries(rooms)
      .filter(([, m]) => m && m.status !== 'deleted')
      .map(([id, m]) => ({ id, worktree: String(m.worktree || '').replace(/\\/g, '/') }))
  })

  // ── Team Chat bus (HOI-16, cutover DB-only 10/11) ────────────────────────
  // bus + registry đã tách sang lib/ (FI-98 SF-D) — main chỉ còn wiring.
  // Seams rooms/REG: DB là kho duy nhất (loadRoomsDb/saveRoomsDb).
  const loadRooms = async () => { let r = {}; withTeamDb((db) => { r = loadRoomsDb(db) }); return r }
  const saveRooms = async (rooms) => withTeamDb((db) => saveRoomsDb(db, rooms))
  const loadReg = async () => { let r = {}; withTeamDb((db) => { r = loadWorkersDb(db) }); return r }
  const saveReg = async (reg) => withTeamDb((db) => saveWorkersDb(db, reg))

  const {
    mirrorRoster,
    livePanes,
    invalidateAliveCache,
    publishTerminals,
    captainEntries,
    publishMindmaps,
    publishProjects,
    publishProviders,
    publishWorkers,
    resolveRoomWorktree,
    resetProjectsThrottle,
  } = createRegistry(orca)
  // Persist sets AUTONOMY qua restart (quick-win CEO 14/11): seed từ kv ngay
  // khi start — set in-memory chỉ là fallback khi DB claim lỗi, trước đây mất
  // khi restart → repost 🎟/POLICY ×2.
  let autonomySetsSeed = { policyPosted: [], wakingRooms: [] }
  try { withTeamDb((db) => { autonomySetsSeed = loadAutonomySets(db) }) } catch { /* DB chưa init → seed rỗng, tick sau persist bù */ }
  const { wakeCaptainFor, wakingRooms } = createWake(orca, {
    resolveRoomWorktree,
    invalidateAliveCache,
    readAutonomy: (room) => readAutonomySettings(orca.host, room),
    // FIX HOI-2FIX — wake inject có confirm delivery: captain pane sống (autonomy
    // enabled) → inject prompt vào pane (turn-start confirm + retry 60s) thay vì
    // bin spawn exit 0 "không làm gì" (hụt âm thầm — HOI-50).
    findCaptainPane: async (room) => {
      const entries = await captainEntries()
      const live = await livePanes()
      const hit = entries.find((c) => c.room === room && live.has(c.pane))
      return hit ? hit.pane : ''
    },
    announce: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    seedWakingRooms: freshWakeRooms(autonomySetsSeed.wakingRooms),
    onWakeChange: () => persistAutonomySets(),
    // HOI-53 mục 3 — captain spawn/vào room → 1 tin tóm tắt phiên (tickets
    // active + PR chờ + quả chốt gần nhất, nguồn tickets DB). Kv mốc
    // team.chat.session_report.<room> chống spam repeated spawn (30').
    onCaptainWake: (room) => maybePostSessionReport({
      room,
      buildReport: () => {
        let active = []
        let lastDone = null
        withTeamDb((db) => {
          active = listActiveTickets(db, room)
          const row = db.prepare("SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'done' ORDER BY updated_at DESC LIMIT 1").get(room)
          if (row) lastDone = { identifier: row.identifier, title: row.title }
        })
        return buildSessionReport({ active, lastDone, room })
      },
      getReportAt: (r) => withTeamDbVal((db) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('team.chat.session_report.' + r)
        if (!row) return 0
        const n = Number(JSON.parse(row.value))
        return Number.isFinite(n) ? n : 0
      }, 0),
      setReportAt: (r, at) => withTeamDb((db) => {
        db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
          .run('team.chat.session_report.' + r, JSON.stringify(at), Date.now())
      }),
      announce: (r, text) => appendLine({ from: 'system', role: 'system', channel: r, text }),
      log: (m) => orca.log('[session-report] ' + m),
    }),
  })
  const { captainSupervisor, watchWorkers } = createSupervisor(orca, { appendLine })
  const { captainAck, captainRoute } = createRouter(orca, { appendLine, captainEntries, livePanes })

  // AUTONOMY slice 2 (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
  // mục 4): poll task source trong tick() có sẵn dưới đây — KHÔNG cron, KHÔNG
  // process mới. Throttle 7' toàn cục (rate-limit Linear free 250 — policy
  // STANDING); enabled=false → tick trả ngay, zero work (S5). Auto-wake qua
  // wakeCaptainFor chỉ chạy khi room enabled=true (guard đầu pollTick) — re-open
  // có giới hạn của auto-wake theo ruling CEO 11/11, không mở cơ chế mới.
  // Provider-agnostic: adapter chọn theo settings.taskSource.kind — slice 2 chỉ
  // wire 'linear'; kind lạ → room bị bỏ qua (log), Jira/GitHub cắm sau (mục 11).
  const autonomyAdapters = { linear: createLinearSource() }
  const autonomyPolicyPosted = new Set(autonomySetsSeed.policyPosted) // fallback in-memory khi DB claim lỗi (nguồn chân lý = kv DB, seed lại khi start)
  // Save blob sets (policyPosted + wakingRooms) vào kv mỗi lần đổi — restart
  // sau đó load lại ở seed phía trên.
  const persistAutonomySets = () => {
    try { withTeamDb((db) => saveAutonomySets(db, { policyPosted: [...autonomyPolicyPosted], wakingRooms: [...wakingRooms] })) }
    catch { /* DB lỗi → in-memory vẫn giữ fallback cho phiên này */ }
  }
  const autonomyPrCommented = new Set() // ticket id đã comment issue nguồn (1 lần/ticket)
  const autonomyMergeAudited = new Set() // ticket id đã comment audit merge (HOI-45 — 1 lần/ticket)
  // Audit trail merge (HOI-45 phần 2): tên instance = basename ORCA_USER_DATA_PATH
  // (orca-dev → 'orca-dev', prod → 'orca'); đính vào comment audit.
  const autonomyInstance = (process.env.ORCA_USER_DATA_PATH || process.env.ORCA_APP_DATA || '').split('/').filter(Boolean).pop() || 'orca'
  // CI summary cho audit: statusCheckRollup gh — đếm pass/fail/pending; rỗng → 'none'.
  const ghPrCiSummary = (ticket) => new Promise((resolve) => {
    if (!ticket.pr_url) return resolve('không thu được (pr_url trống)')
    execFileCb('gh', ['pr', 'view', ticket.pr_url, '--json', 'statusCheckRollup'], { encoding: 'utf8', timeout: 20_000 },
      (e, stdout) => {
        if (e) return resolve('không thu được (gh lỗi)')
        try {
          const roll = JSON.parse(stdout).statusCheckRollup || []
          const c = { pass: 0, fail: 0, pending: 0 }
          for (const s of roll) {
            const concl = String((s && (s.conclusion || s.state)) || '').toUpperCase()
            if (['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(concl)) c.pass++
            else if (['FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED'].includes(concl)) c.fail++
            else c.pending++
          }
          resolve(roll.length ? `CI ${c.pass} pass / ${c.fail} fail / ${c.pending} pending` : 'none')
        } catch { resolve('không thu được (JSON hỏng)') }
      })
  })
  // Slice 4 — giám sát PR (gh pr view --json state; KHÔNG auto-merge, CEO merge
  // bằng tay): pr_open → merged → done. Ticket pr_open chưa comment → comment
  // issue nguồn qua adapter seam (orca linear comment add; fire-and-forget + log).
  const ghViewPrState = (ticket) => new Promise((resolve, reject) => {
    if (!ticket.prUrl) return reject(new Error('ticket ' + ticket.identifier + ' thiếu pr_url'))
    execFileCb('gh', ['pr', 'view', ticket.prUrl, '--json', 'state'], { encoding: 'utf8', timeout: 20_000 },
      (e, stdout, stderr) => {
        if (e) return reject(new Error('gh pr view fail: ' + (String(stderr || '').trim().split('\n').filter(Boolean).pop() || e.message)))
        try { resolve(JSON.parse(stdout).state || '') } catch (pe) { reject(new Error('gh pr view JSON hỏng — ' + pe.message)) }
      })
  })
  // HOI-46 B2 — quality gate: 1 call gh lấy CI rollup + reviews cho 1 PR.
  // Fail-soft: resolve null (prGateDecision → wait, giữ nguyên trạng thái).
  const ghPrGateInfo = (ticket) => new Promise((resolve) => {
    if (!ticket.prUrl) return resolve(null)
    execFileCb('gh', ['pr', 'view', ticket.prUrl, '--json', 'statusCheckRollup,reviews'], { encoding: 'utf8', timeout: 20_000 },
      (e, stdout) => {
        if (e) return resolve(null)
        try {
          const j = JSON.parse(stdout)
          const roll = j.statusCheckRollup || []
          const c = { total: roll.length, fail: 0, pending: 0 }
          for (const s of roll) {
            const concl = String((s && (s.conclusion || s.state)) || '').toUpperCase()
            if (['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(concl)) continue
            if (['FAILURE', 'TIMED_OUT', 'ACTION_REQUIRED', 'ERROR', 'CANCELLED'].includes(concl)) c.fail++
            else c.pending++
          }
          resolve({ rollup: c, reviews: (j.reviews || []).map((r) => String((r && r.state) || '').toUpperCase()) })
        } catch { resolve(null) }
      })
  })
  const autonomyPrReadyCommented = new Set() // ticket id đã comment "PR ready" (1 lần/ticket)
  const autonomyPrGateLogged = new Set() // ticket|action|reason đã log — chống spam mỗi tick
  const monitorPrs = (room) => new Promise((resolve) => {
    let db = null
    withTeamDb((d) => { db = d })
    if (!db) return resolve({ merged: [] }) // DB chưa init — tick kế thử lại
    pollPrStates(db, room, {
      viewPr: ghViewPrState,
      log: (m) => orca.log(m),
      // HOI-53 mục 4 — flip merged→done đăng 1 tin room (CEO thấy rule encoded
      // chạy); announce fail-soft đã nuốt trong lib.
      announce: (r, text) => appendLine({ from: 'system', role: 'system', channel: r, text: '✅ ' + text }),
    })
      .then(async (out) => {
        // Comment issue nguồn lúc pr_open — 1 lần/ticket (in-memory set).
        for (const t of db.prepare("SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'pr_open'").all(room)) {
          if (autonomyPrCommented.has(t.id)) continue
          autonomyPrCommented.add(t.id)
          const text = buildPrCommentText({ identifier: t.identifier, title: t.title }, t.pr_url)
          void autonomyAdapters.linear.comment(t.issue_id, text)
            .catch((e) => orca.log('[autonomy-pr] comment ' + t.identifier + ' lỗi: ' + ((e && e.message) || e)))
        }
        // HOI-46 B2 — quality gate (KHÔNG tự merge): CI xanh + APPROVED → comment
        // "PR ready" 1 lần/ticket; CI đỏ / change request → blocked + lastError;
        // chưa đủ (pending / chưa review / gh lỗi) → giữ nguyên, tick sau thử lại.
        for (const t of db.prepare("SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'pr_open'").all(room)) {
          let decision = null
          // Why pr_url: t là raw DB row (snake_case) — ghPrGateInfo đọc prUrl.
          try { decision = prGateDecision(await ghPrGateInfo({ prUrl: t.pr_url })) }
          catch (e) { decision = { action: 'wait', reason: 'gate: ' + ((e && e.message) || e) } }
          // Why log chỉ khi reason đổi: gate 'wait' im lặng đã giấu 1 bug wiring.
          const gateKey = t.id + '|' + decision.action + '|' + decision.reason
          if (!autonomyPrGateLogged.has(gateKey)) {
            autonomyPrGateLogged.add(gateKey)
            orca.log('[autonomy-pr] gate ' + t.identifier + ' → ' + decision.action + ' — ' + decision.reason)
          }
          if (decision.action === 'ready') {
            if (!autonomyPrReadyCommented.has(t.id)) {
              autonomyPrReadyCommented.add(t.id)
              const text = buildPrReadyText({ identifier: t.identifier, title: t.title }, t.pr_url)
              void autonomyAdapters.linear.comment(t.issue_id, text)
                .catch((e) => orca.log('[autonomy-pr] ready comment ' + t.identifier + ' lỗi: ' + ((e && e.message) || e)))
            }
          } else if (decision.action === 'blocked') {
            const r = blockTicketForPr(db, t.id, decision.reason)
            orca.log('[autonomy-pr] gate chặn ' + t.identifier + ' → ' + r.status + (r.notifyRoom ? ' (notify room)' : ''))
          }
        }
        // Audit trail merge (HOI-45 phần 2): ticket VỪA chuyển done do merged —
        // transition chạy đúng 1 lần nên out.merged không lặp giữa các tick;
        // set in-memory chặn trường hợp reopen rồi merge lại.
        for (const t of out.merged || []) {
          if (autonomyMergeAudited.has(t.id)) continue
          autonomyMergeAudited.add(t.id)
          void ghPrCiSummary(t)
            .then((ci) => autonomyAdapters.linear.comment(t.issueId,
              buildMergeAuditText(t, { instance: autonomyInstance, ci, prUrl: t.prUrl })))
            .catch((e) => orca.log('[autonomy-pr] audit ' + t.identifier + ' lỗi: ' + ((e && e.message) || e)))
          // HOI-46 B3 — Linear sync ngược lúc done: merged → Done + comment mốc
          // (PR link + merge) 1 lần/ticket — kv dedupe, fail-soft.
          void syncLinearTicketState(t, {
            room, commentText: buildLinearDoneComment(t, room),
            kvClaim: cronKvClaim, kvSet: cronKvSet, log: (m) => orca.log(m),
          })
        }
        // HOI-53 mục 1 — sweep worktree rác tại ĐIỂM done-flip: room không
        // ticket non-terminal, không worker sống, không captain pane sống →
        // orca worktree rm (fail-soft: lỗi 1 path không giết tick).
        if ((out.merged || []).length > 0) {
          try {
            const live = await livePanes()
            const activeRooms = new Set((await captainEntries()).filter((c) => live.has(c.pane)).map((c) => c.room))
            let sweepCandidatesSrc = []
            withTeamDb((db) => {
              sweepCandidatesSrc = db.prepare("SELECT id, worktree FROM rooms WHERE status = 'open'").all()
              for (const r of db.prepare("SELECT DISTINCT room FROM tickets WHERE archived_at = 0 AND status IN ('queued','planning','building','review','pr_open')").all()) activeRooms.add(r.room)
              for (const r of db.prepare('SELECT DISTINCT room FROM workers WHERE ended_at IS NULL').all()) activeRooms.add(r.room)
            })
            // rootAllow = workspaces root của Orca — chỉ child worktrees thật
            // được sweep; primary checkouts (room #orca = repo chính) ngoài tầm với.
            const candidates = selectSweepRooms({ rooms: sweepCandidatesSrc, activeRooms, keepPaths: [], rootAllow: join(homeDir(), 'orca', 'workspaces') })
            if (candidates.length > 0) {
              await sweepWorktrees({
                candidates,
                remove: (wt) => new Promise((resolve, reject) => {
                  execFileCb(orcaBin(), ['worktree', 'rm', '--worktree', 'path:' + wt],
                    { timeout: 60_000, env: orcaCliEnv() },
                    (e, _so, se) => e ? reject(new Error(String(se || '').trim().split('\n').filter(Boolean).pop() || e.message)) : resolve())
                }),
                log: (m) => orca.log(m),
              })
            }
          } catch (e) { orca.log('[worktree-sweep] lỗi tick: ' + ((e && e.message) || e)) }
        }
        // HOI-55 slice D — done ticket quá 24h → archive (không xoá dữ liệu);
        // fail-soft: archive lỗi không giết tick PR.
        try { withTeamDb((db) => { archiveDoneTickets(db, room) }) } catch (e) { orca.log('[autonomy-pr] archive lỗi: ' + ((e && e.message) || e)) }
        resolve(out)
      })
      .catch((e) => { orca.log('[autonomy-pr] lỗi tick: ' + ((e && e.message) || e)); resolve({ merged: [] }) })
  })
  const autonomyPoll = createAutonomyPoll({
    readSettings: (room) => readAutonomySettings(orca.host, room),
    // HOI-54 tick adaptive: có ticket active (building/review/pr_open) → poll
    // 2' thay vì 7' — phản ứng nhanh khi đang chạy pipeline, giãn khi idle.
    intervalFor: async (room) => {
      try {
        const n = withTeamDb((db) => listTicketsByStates(db, room, ['building', 'review', 'pr_open']).length)
        return n > 0 ? 2 * 60_000 : null
      } catch { return null }
    },
    fetchIssues: ({ taskSource, updatedSince }) => {
      // HOI-55 slice C — credential chết (watchdog rule c ghi streak ≥3):
      // skip fetch — hết retry lỗi mỗi tick; preflight OK → streak reset → chạy lại.
      let credStreak = 0
      withTeamDb((db) => {
        const r = db.prepare('SELECT value FROM kv WHERE key = ?').get('autonomy.linear.failStreak')
        credStreak = r ? (Number(r.value) || 0) : 0
      })
      if (credStreak >= 3 && taskSource.kind === 'linear') {
        // Streak là của LINEAR — khi có adapter khác chỉ skip đúng kind (review P2-4).
        orca.log('[autonomy-poll] skip fetch — linear credential failStreak=' + credStreak + ' (đợi reconnect)')
        return Promise.resolve([])
      }
      const adapter = autonomyAdapters[taskSource.kind]
      if (!adapter) throw new Error('taskSource.kind chưa hỗ trợ: ' + taskSource.kind)
      return adapter.fetchIssues({ projectId: taskSource.projectId, stateIds: taskSource.stateIds, updatedSince })
    },
    enqueue: ({ room, provider, issue }) => withTeamDb((db) => {
      ensureRoom(db, room) // tickets.room REFERENCES rooms(id) — room lạ vẫn chèn được
      const t = insertTicket(db, {
        room, provider, issueId: issue.issueId,
        identifier: issue.identifier, title: issue.title,
        issueUrl: issue.url || null, // HOI-43: link Linear cho tin briefing
        priority: issue.priority ?? null, // HOI-53 mục 2: thứ tự nhặt queue
      })
      if (t) {
        // HOI-46 B3 — Linear sync ngược lúc import: queued → Todo (idempotent, fail-soft).
        void syncLinearTicketState(t, { room, kvClaim: cronKvClaim, kvSet: cronKvSet, log: (m) => orca.log(m) })
      }
      return t
    }),
    countActive: (room) => { let n = 0; withTeamDb((db) => { n = listActiveTickets(db, room).length }); return n },
    // Re-wake (ruling CEO 14/11): room đầy nhưng còn queued chưa nhận → wake lại
    // captain nhặt backlog (chỉ tick fetch thật — throttle 7' chống lặp).
    // Mở rộng building stale (CEO 14/11): dispatch registry live của instance =
    // workers table (ended_at IS NULL) + orchestration worker-list — ticket
    // building với dispatch lạ (instance Production ôm chéo, không ai làm) vào
    // list; orchestration fail → chỉ nguồn workers table; cả hai rỗng → null =
    // fallback stale 15' trong listQueuedUnclaimedTickets.
    listQueuedUnclaimed: async (room) => {
      const orchOut = await new Promise((res) => execFileCb(orcaBin(), ['orchestration', 'worker-list', '--json'], { timeout: 15000, env: orcaCliEnv() }, (e, o) => res(e ? '' : (o || ''))))
      let orch = []
      if (orchOut) { try { orch = JSON.parse(orchOut).result.workers || [] } catch { /* JSON hỏng → nguồn workers table thôi */ } }
      let dbDispatches = []
      withTeamDb((db) => { dbDispatches = db.prepare("SELECT DISTINCT dispatch FROM workers WHERE dispatch IS NOT NULL AND dispatch <> '' AND ended_at IS NULL").all().map((r) => r.dispatch) })
      const known = new Set(dbDispatches)
      for (const w of orch) { const d = (w && (w.dispatchId || w.dispatch)) || ''; if (d) known.add(d) }
      let out = []
      withTeamDb((db) => { out = listQueuedUnclaimedTickets(db, room, { activeDispatchIds: known.size > 0 ? [...known] : null }) })
      return out
    },
    // Guard chống lặp re-wake building stale: kv claim 1 lần/batch — ticket đổi
    // state (updated_at đổi) → signature batch đổi → được wake lại. DB lỗi →
    // withTeamDbVal fallback true (fail-open — tin nhắc quan trọng hơn dedupe).
    claimRewake: (room, tickets) => withTeamDbVal((db) => claimRewakeBatch(db, room, tickets), true),
    writeSettings: (room, s) => writeAutonomySettings(orca.host, room, s),
    // Slice 3: wake do ticket — tin 🎟 (ticket + chỉ dẫn) vào room TRƯỚC khi
    // wake (captain ACK sẽ đọc room thấy ngay).
    // CEO 14/11 fix spam ×27-32: dedupe BỀN VỮNG ở DB (claim nguyên tử) — hết
    // set in-memory `autonomyPolicyPosted` làm nguồn chân lý (mất khi restart,
    // các host cùng DB không thấy set của nhau → post lặp mỗi tick fetch).
    // Claim DB lỗi → fail-open qua set in-memory (tin thông báo quan trọng hơn
    // dedupe khi DB hỏng — appendLine cũng chết nếu DB hỏng nên thực tế vô hại).
    wake: async (room, tickets) => {
      const s = await readAutonomySettings(orca.host, room)
      const postPolicy = withTeamDbVal((db) => claimRoomPolicyPosted(db, room),
        !autonomyPolicyPosted.has(room))
      if (postPolicy) {
        autonomyPolicyPosted.add(room)
        persistAutonomySets()
        await appendLine({ from: 'system', role: 'system', channel: room, text: autonomyPolicyText() }).catch(() => {})
      }
      const first = tickets && tickets[0]
      if (first) {
        const postTicket = withTeamDbVal((db) => claimTicketNotified(db, first.id), true)
        if (postTicket) {
          // HOI-24 cụm 2a: claim-first giữ nguyên (chống race 2 host) — append
          // fail → kv pending_announce, tick kế retry CHỈ phần append.
          const text = ticketRoomMessage(first, { maxConcurrent: s.maxConcurrent })
          const posted = await appendLine({ from: 'system', role: 'system', channel: room, text }).then(() => true, () => false)
          if (posted) {
            withTeamDb((db) => clearPendingAnnounce(db, first.id))
          } else {
            withTeamDb((db) => savePendingAnnounce(db, first.id, room, text))
            orca.log('[autonomy] tin 🎟 append fail — pending retry ticket ' + first.id)
          }
        }
      }
      await wakeCaptainFor(room)
    },
    // Fix ngâm queue 15/11: ingest INSERT lần đầu → tick cron NGAY cho room
    // (force bỏ throttle 7'; in-flight/claim guard vẫn chạy ở lib loop).
    // HOI-57 seam 2: bump respawn trước tick — ticket mới đánh thức cron ngủ.
    onIngest: (room) => {
      withTeamDb((db) => bumpCronRespawn(db, room))
      return autonomyCronLoop.cronTick(room, { force: true })
    },
    monitorPrs,
    // HOI-21 mục 1 (pilot observability): sau mỗi FETCH THẬT → 1 tin system gọn
    // vào room — CEO thấy autonomy sống mỗi 7 phút (hook lib chỉ gọi khi fetch).
    observe: async (room, { fetched, newTickets, tickets }) => {
      const states = (tickets || []).map((t) => t.identifier + ':' + t.status).join(' ')
      await appendLine({ from: 'system', role: 'system', channel: room,
        text: '🔄 poll: fetched ' + fetched + ' · mới ' + newTickets + ' · tickets [' + states + ']' }).catch(() => {})
    },
    listActive: (room) => {
      let out = []
      withTeamDb((db) => { out = listActiveTickets(db, room).map((t) => ({ identifier: t.identifier, status: t.status })) })
      return out
    },
    log: (m) => orca.log('[autonomy] ' + m),
  })

  // HOI-21 mục 8: ticket blocked/pr_open → notification hệ thống nhắc CEO
  // (seam notifications.show có sẵn; dedupe kv 1 lần/ticket/state — claim trước
  // show, show lỗi vẫn giữ claim KHÔNG retry; chỉ room autonomy enabled).
  const ticketNotifier = createTicketNotifier({
    readSettings: (room) => readAutonomySettings(orca.host, room),
    listTicketsByState: (room, states) => withTeamDbVal((db) => listTicketsByStates(db, room, states), []),
    claimNotified: (ticketId, state) => withTeamDbVal((db) => claimTicketStateNotified(db, ticketId, state), false),
    notify: (n) => orca.host.call('notifications.show', n),
    log: (m) => orca.log('[autonomy-notify] ' + m),
  })

  // HOI-24 cụm 2a: retry tin 🎟 pending (claim thắng nhưng appendLine fail).
  // Throttle 60s in-memory — append sống lại thường trong 1', đủ nhanh cho tin
  // thông báo, không đôn tick 2s làm DB.
  let lastPendingRetryAt = 0
  const retryPendingAnnounces = createPendingAnnouncer({
    listPending: () => withTeamDbVal((db) => listPendingAnnounces(db), []),
    clearPending: (ticketId) => withTeamDb((db) => clearPendingAnnounce(db, ticketId)),
    appendLine: (m) => appendLine(m),
    log: (m) => orca.log('[autonomy-announce] ' + m),
  })

  // HOI-71 snooze + nhắc việc: entry đến hạn + lane rảnh + room không bận →
  // claim fired nguyên tử (chống double-push 2 host) → appendLine ⏰ từ captain
  // rồi xoá entry + nhả claim; thiếu điều kiện giữ entry, tick kế thử lại.
  // Throttle 60s in-memory như pending retry — tick 2s không đôn DB.
  let lastSnoozePushAt = 0
  const pushDueSnoozes = async () => {
    const rooms = await loadRooms()
    const due = withTeamDbVal((db) => dueSnoozes(db, Date.now()), [])
    for (const s of due) {
      if (!rooms[s.room] || rooms[s.room].status !== 'open') continue
      const ok = withTeamDbVal((db) => {
        if (!shouldPushSnooze(db, s.room, s, Date.now())) return false
        return claimSnoozeFired(db, s.room, s.id)
      }, false)
      if (!ok) continue
      try {
        await appendLine({ from: 'captain', role: 'captain', channel: s.room,
          text: '⏰ Snooze ' + s.id + ': ' + s.text + (s.reason ? ' — ' + s.reason : '') })
      } catch {
        // append fail → nhả claim, tick kế retry (không xoá entry).
        withTeamDb((db) => releaseSnoozeFired(db, s.room, s.id))
        continue
      }
      try {
        withTeamDb((db) => { snoozeCancel(db, s.room, s.id); releaseSnoozeFired(db, s.room, s.id) })
        orca.log('[snooze] room #' + s.room + ' đã nhắc lại ' + s.id)
      } catch (e) {
        // Đã push xong — lỗi xoá entry chỉ log, giữ claim chặn push lặp sớm
        // (claim quá TTL 5p tự thải nên không kẹt vĩnh viễn).
        orca.log('[snooze] xoá entry #' + s.room + '/' + s.id + ' lỗi: ' + ((e && e.message) || e))
      }
    }
  }

  // Phương án A — re-prompt seam (CEO duyệt 14/11; bổ sung CEO 15/11): captain
  // claude REPL idle ở prompt trống dù tickets queued/building/review còn →
  // inject prompt tiếp tục vào pane (1 lần/5 phút, kv DB chống spam; reset khi
  // tin captain mới/tickets đổi state). Inject qua `orca terminal send` +
  // orcaCliEnv() — đúng instance daemon, KHÔNG đụng prod; delivery confirm bằng
  // exit code + retry 3 lần, fail hết → mốc reset cho tick kế thử lại. Mỗi lần
  // inject thành công PHẢI announce tương ứng vào room (Wakii thấy captain được
  // nhắc — minh bạch). Chỉ room autonomy enabled (guard ở chỗ gọi tick).
  const captainReprompt = createCaptainReprompt({
    listBuildingOrReview: (room) => {
      let out = []
      // HOI-55 slice B: thêm title — reprompt "Đang chờ: <id> <status> — <title>".
      // Thứ tự ổn định (priority bậc → cũ trước) — reviewer HOI-55 P2.
      withTeamDb((db) => {
        out = db.prepare(`SELECT identifier, status, title FROM tickets
          WHERE room = ? AND status IN ('building','review','queued') AND archived_at = 0
          ORDER BY CASE WHEN priority = 1 THEN 0 WHEN priority = 2 THEN 1 ELSE 2 END, created_at`).all(room)
      })
      return out
    },
    // HOI-55 slice B: tin room mới nhất — ngữ cảnh 1 dòng trong reprompt.
    // Lọc sender system (poll/announce reprompt lặp chính nó — reviewer HOI-55 P2).
    lastRoomMessage: (room) => {
      let text = ''
      withTeamDb((db) => {
        const row = db.prepare("SELECT payload FROM messages WHERE room = ? AND sender != 'system' ORDER BY id DESC LIMIT 1").get(room)
        if (row) { try { text = String(JSON.parse(row.payload).text || '') } catch { text = '' } }
      })
      return text
    },
    lastCaptainMessageAt: (room) => {
      let at = 0
      withTeamDb((db) => {
        const row = db.prepare("SELECT MAX(ts) AS t FROM messages WHERE room = ? AND sender = 'captain'").get(room)
        at = (row && row.t) || 0
      })
      return at
    },
    captainPaneOf: async (room) => {
      const entries = await captainEntries()
      const live = await livePanes()
      const hit = entries.find((c) => c.room === room && live.has(c.pane))
      return hit ? hit.pane : ''
    },
    // kv DB (bảng kv) — sống qua restart + multi-host cùng DB, như claimRoomPolicyPosted.
    getRepromptState: (room) => {
      let st = null
      withTeamDb((db) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('captain.reprompt.' + room)
        if (row) { try { st = JSON.parse(row.value) } catch { st = null } }
      })
      return st
    },
    setRepromptState: (room, state) => withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
        .run('captain.reprompt.' + room, JSON.stringify(state), Date.now())
    }),
    inject: (room, pane, text) => new Promise((resolve) => {
      const orcaBinPath = process.env.ORCA_BIN || 'orca'
      execFileCb(orcaBinPath, ['terminal', 'send', '--terminal', pane, '--text', text, '--enter'],
        { timeout: 15000, env: orcaCliEnv() }, (e) => {
          if (e) orca.log('[reprompt] inject lỗi room #' + room + ': ' + (e.message || e))
          resolve({ ok: !e })
        })
    }),
    // CEO 15/11 (bổ sung luật 6 heartbeat): inject reprompt → PHẢI post tin
    // tương ứng vào room — Wakii thấy captain được nhắc (minh bạch).
    announce: (room, text) => appendLine({ from: 'system', role: 'system', channel: room,
      text: '🔁 Reprompt tự động → captain: ' + text }).catch(() => {}),
    log: (m) => orca.log('[reprompt] ' + m),
  })

  // HOI-23 P1 — watchdog observe-only (CEO duyệt [PLAN] 14/11): ĐỌC workers/
  // panes/messages + post ⚠️ vào room, KHÔNG mutation (phase 2 mới dispatch/
  // respawn). Rules: (a) worker live im >30' IDLE-WARN / >45' STUCK (dedupe kv
  // claim INSERT OR IGNORE — 2 host cùng DB chỉ 1 host post; reset khi worker
  // có tin mới); (b) ticket building + room im >30' → nhắc captain checklist
  // (defect A1); (c) preflight Linear tick đầu phiên fail → ⚠️ 1 lần. Guard
  // room autonomy enabled ở chỗ gọi tick (cùng loop reprompt).
  const watchdog = createWatchdog({
    // HOI-23 hoàn thiện (pilot finding #1 18:30): workers table chỉ có captain
    // — worker team-orch không ghi bảng này → rule (a) mù. Merge nguồn (b)
    // orchestration worker-list (orcaCliEnv — đúng instance daemon như
    // captain-alive); 2 seam dùng cùng field pane (terminal handle) để Set khớp.
    listWorkers: async (room) => {
      let out = []
      withTeamDb((db) => { out = db.prepare('SELECT pane, name, dispatch, hired_at FROM workers WHERE room = ? AND ended_at IS NULL').all(room).map((r) => ({ pane: r.pane, name: r.name, dispatch: r.dispatch, hiredAt: r.hired_at })) })
      const orchOut = await new Promise((res) => execFileCb(orcaBin(), ['orchestration', 'worker-list', '--json'], { timeout: 15000, env: orcaCliEnv() }, (e, o) => res(e ? '' : o)))
      let orch = []
      if (orchOut) { try { orch = JSON.parse(orchOut).result.workers || [] } catch { /* JSON hỏng → nguồn (a) thôi */ } }
      return mergeOrchestrationWorkers(out, orch)
    },
    livePanes,
    lastMessageAt: (room, sender, opts = {}) => {
      let at = 0
      withTeamDb((db) => {
        // HOI-55 slice A: opts.since — chỉ tin SAU mốc (watchdog đo idle theo
        // phiên hired_at, không tính tin phiên cũ). since rỗng/rác = mọi tin.
        const since = Number.isFinite(opts.since) && opts.since > 0 ? opts.since : 0
        const row = sender
          ? db.prepare('SELECT MAX(ts) AS t FROM messages WHERE room = ? AND sender = ? AND ts > ?').get(room, sender, since)
          : db.prepare('SELECT MAX(ts) AS t FROM messages WHERE room = ?').get(room)
        at = (row && row.t) || 0
      })
      return at
    },
    listBuildingTickets: (room) => {
      let out = []
      withTeamDb((db) => { out = db.prepare("SELECT identifier FROM tickets WHERE room = ? AND archived_at = 0 AND status = 'building'").all(room) })
      return out
    },
    // HOI-25 slice 3 — rule (d) TICKET-STALL: building/review đo theo updated_at
    // của TICKET (mục 4). Observe-only — chỉ ĐỌC + ⚠️.
    listStallTickets: (room) => {
      let out = []
      withTeamDb((db) => { out = db.prepare("SELECT id, identifier, status, dispatch_id AS dispatch, pr_url AS prUrl, updated_at AS updatedAt FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('building','review')").all(room) })
      return out
    },
    // stallMs configurable settings (autonomy per-room); null/rác → default 45'.
    stallMsFor: async (room) => {
      const s = await readAutonomySettings(orca.host, room)
      return Number.isFinite(s.stallMs) && s.stallMs >= 60_000 ? s.stallMs : 45 * 60_000
    },
    // HOI-30 — ACTION seams (DONE hộ + respawn worker pane chết). Evidence-
    // only: orchestration state là bằng chứng; mọi hành động post room (lib
    // compose text, đây chỉ SQL/CLI). orchWorkers chỉ bị gọi khi có ticket
    // actionable (lib gate) — không đắt thêm tick thường.
    orchWorkers: (_room) => new Promise((res) => {
      execFileCb(orcaBin(), ['orchestration', 'worker-list', '--json'], { timeout: 15000, env: orcaCliEnv() }, (e, o) => {
        if (e) return res([])
        try { res(JSON.parse(o).result.workers || []) } catch { res([]) }
      })
    }),
    actDone: async (room, text, ticket) => {
      await appendLine({ from: 'system', role: 'system', channel: room, text })
      withTeamDb((db) => {
        db.prepare("UPDATE tickets SET status = 'review', updated_at = ? WHERE id = ? AND status = 'building'")
          .run(Date.now(), ticket.id)
      })
    },
    respawnWorker: (_room, _ticket, w) => new Promise((res) => {
      execFileCb(orcaBin(), ['orchestration', 'worker-show', '--dispatch', w.dispatchId, '--json'], { timeout: 15000, env: orcaCliEnv() }, (eShow, oShow) => {
        let runId = ''
        if (!eShow && oShow) { try { runId = JSON.parse(oShow).result.runId || '' } catch { /* JSON hỏng */ } }
        if (!runId) return res({ ok: false, detail: 'worker-show không có runId (dispatch rác/hết hạn)' })
        execFileCb(orcaBin(), ['orchestration', 'worker-start', '--retry-of', w.dispatchId, '--run', runId, '--json'], { timeout: 60000, env: orcaCliEnv() }, (eStart, oStart) => {
          if (eStart && !oStart) return res({ ok: false, detail: 'worker-start exec fail: ' + (eStart.message || eStart) })
          let started = null
          try { started = JSON.parse(oStart) } catch { return res({ ok: false, detail: 'worker-start JSON hỏng' }) }
          if (!started || started.ok !== true) {
            return res({ ok: false, detail: (started && started.error && started.error.message) || 'worker-start từ chối' })
          }
          res({ ok: true, detail: (started.result && (started.result.dispatchId || started.result.terminal)) || '' })
        })
      })
    }),
    listDispatchTickets: (room) => {
      let out = []
      withTeamDb((db) => { out = db.prepare('SELECT dispatch_id AS dispatch, identifier FROM tickets WHERE room = ? AND archived_at = 0 AND dispatch_id IS NOT NULL').all(room) })
      return out
    },
    warn: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    // TASK C (CEO duyệt plan 15/11): warn class stall/blocker → wake captain qua
    // wakeCaptainFor hiện có (spawn/re-prompt đã có delivery riêng — composer-wait
    // + replace-on-stale); watchdog tự log 📨/🔁. In-flight set chống spawn trùng.
    wake: (room) => wakeCaptainFor(room),
    // HOI-55 slice C — kv đọc/ghi cho streak credential (poll skip khi ≥3).
    kvGet: (key) => withTeamDbVal((db) => {
      const r = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
      return r ? r.value : null
    }, null),
    kvSet: (key, value) => withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
        .run(key, String(value), Date.now())
    }),
    kvClaim: (key, value) => {
      let claimed = false
      withTeamDb((db) => {
        const info = db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
          .run(key, String(value), Date.now())
        claimed = info.changes === 1
      })
      return claimed
    },
    preflightLinear: () => new Promise((resolve) => {
      const orcaBinPath = process.env.ORCA_BIN || 'orca'
      execFileCb(orcaBinPath, ['linear', 'list', '--limit', '1'], { timeout: 20_000, env: orcaCliEnv() }, (e) => resolve(!e))
    }),
    log: (m) => orca.log('[watchdog] ' + m),
  })

  // HOI-25 Slice 1 — headless cron loop IN-PROCESS (CEO duyệt design 14/11,
  // [PLAN] weaver duyệt Captain): decideTick mỗi 7 phút/room (throttle closure
  // trong lib — tick 2s gọi mỗi vòng là rẻ). Spawn claude -p headless qua
  // orcaCliEnv() — đúng instance dev (bài học env-injection 14/11). Guard
  // double-run 2 lớp kv (claim nguyên tử theo ticketId:updatedAt + in-flight
  // 25') — lib lo; seams dưới chỉ SQL + spawn. KHÔNG auto-merge; attempts cap
  // 2 → blocked, không retry (decideTick + markBlocked).
  const cronKvGet = (key) => {
    let v = null
    withTeamDb((db) => {
      const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
      if (row) v = row.value
    })
    return v
  }
  const cronKvSet = (key, val) => withTeamDb((db) => {
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(key, String(val), Date.now())
  })
  const cronKvDel = (key) => withTeamDb((db) => {
    db.prepare('DELETE FROM kv WHERE key = ?').run(key)
  })
  // Fix ngâm queue 15/11: nguồn đọc/xoá in-flight dùng chung cho seam loop +
  // callback exit của child (owner check qua clearInFlightIfOwner).
  const cronInFlightRead = (room) => {
    const at = Number(cronKvGet('team.chat.autonomy.cron.inflight.' + room))
    return Number.isFinite(at) && at > 0 ? { at } : null
  }
  const cronInFlightClear = (room) => cronKvDel('team.chat.autonomy.cron.inflight.' + room)
  const cronKvClaim = (key) => {
    let claimed = false
    withTeamDb((db) => {
      claimed = db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
        .run(key, '1', Date.now()).changes > 0
    })
    return claimed
  }
  const roomWorktreeOf = (room) => {
    let wt = ''
    withTeamDb((db) => {
      const r = db.prepare('SELECT worktree FROM rooms WHERE id = ?').get(room)
      wt = (r && r.worktree) || ''
    })
    return wt
  }
  const spawnHeadlessCaptain = async (room, ticket, at) => {
    // cwd: rooms.worktree trước; null/rỗng → fallback checkout chính (duyệt
    // Captain ghi chú 3): main worktree của instance qua CLI (orcaCliEnv).
    let cwd = roomWorktreeOf(room)
    if (!cwd || !existsSync(cwd)) {
      const out = await new Promise((res) => execFileCb(orcaBin(), ['worktree', 'list', '--json'],
        { timeout: 15000, env: orcaCliEnv() }, (e, o) => res(e ? '' : (o || ''))))
      if (out) {
        try {
          const main = (JSON.parse(out).result.worktrees || []).find((w) => w.isMainWorktree)
          cwd = (main && main.path) || ''
        } catch { /* JSON hỏng → cwd rỗng → bỏ spawn */ }
      }
    }
    if (!cwd || !existsSync(cwd)) {
      orca.log('[autonomy-cron] room #' + room + ' không xác định được cwd — bỏ spawn ticket ' + ticket.identifier)
      return
    }
    // Brief copy claude_prompt của cron-run.sh + POLICY room + rule tự báo
    // room + heartbeat. KHÔNG bao giờ gh pr merge (điều design CEO).
    const prompt = [
      'Xử lý 1 ticket chưa terminal cao nhất: sqlite3 đọc team-chat.db (bảng tickets, room #' + room + ') ticket id=' + ticket.id + ' identifier=' + ticket.identifier
        + ' + POLICY trong room #' + room + ' qua team-chat read (tự động ĐÃ DUYỆT, không cần hỏi)',
      '→ làm việc trong repo hiện tại → commit (KHÔNG đính Co-Authored-By AI) → tạo PR (KHÔNG bao giờ gh pr merge)',
      '→ cập nhật tickets DB (status + pr_url) → post 1 tin mốc vào room #' + room,
      '→ thoát.',
      'DB + settings derive từ env ORCA_USER_DATA_PATH/ORCA_APP_DATA (instance này, KHÔNG đụng instance khác).',
      // HOI-26 AUTONOMY MODE — gate lớn/nhỏ + fence + kill switch (brief là
      // kênh hiện hành; POLICY room post 1 lần nên không thấy bản mới).
      autonomyBriefRules(),
      // HOI-40 — captain mới nạp trạng thái kỹ thuật theo project (docs/knowledge/*-tech.md của cwd).
      projectTechBlock(cwd),
      // HOI-38 — CEO profile: chỉ thị lặp của CEO từ lịch sử room → áp dụng
      // trực tiếp, ít hỏi thừa. Rỗng/không có tin owner → block rỗng, bỏ qua.
      (() => {
        let rows = []
        withTeamDb((db) => {
          rows = db.prepare('SELECT sender, role, payload, ts FROM messages WHERE room = ? ORDER BY ts DESC, id DESC LIMIT 500').all(room).reverse()
        })
        return ceoProfileBlock(rows)
      })(),
    ].filter(Boolean).join(' ')
    // Job nền dài LUÔN bọc caffeinate -is (darwin) — idle sleep đóng băng job.
    const { cmd, args } = buildCronSpawnCommand(resolveClaudeBin(), ['-p', prompt, '--dangerously-skip-permissions'])
    // Fix ngâm queue 15/11: child exit → nhả kv in-flight NGAY (owner check —
    // chỉ xoá nếu marker vẫn là của spawn này; marker mới hơn = spawn khác).
    const child = execFileCb(cmd, args,
      { cwd, env: orcaCliEnv(), detached: true, stdio: 'ignore' },
      () => { void clearInFlightIfOwner(cronInFlightRead, cronInFlightClear, room, at).catch(() => {}) })
    child.unref()
    // attempts++ ngay khi dispatch (như bump_attempts cron-run.sh): session
    // chết im không respawn vô hạn — cap 2 decideTick chặn vòng sau.
    withTeamDb((db) => {
      db.prepare('UPDATE tickets SET attempts = attempts + 1, updated_at = ? WHERE id = ?').run(Date.now(), ticket.id)
    })
    orca.log('[autonomy-cron] spawn claude -p ticket ' + ticket.identifier + ' cwd=' + cwd + ' pid=' + child.pid)
    // HOI-46 B3 — Linear sync ngược lúc claim: captain nhận ticket → In Progress.
    // Idempotent (kv dedupe 1 lần/ticket/state), fail-soft — sync lỗi không đụng pipeline.
    void syncLinearTicketState(ticket, { linearState: 'In Progress', room, kvClaim: cronKvClaim, kvSet: cronKvSet, log: (m) => orca.log(m) })
  }
  const autonomyCronLoop = createAutonomyCronLoop({
    readSettings: (room) => readAutonomySettings(orca.host, room),
    readTickets: (room) => {
      let out = []
      withTeamDb((db) => {
        out = db.prepare("SELECT id, identifier, status, attempts, updated_at, created_at FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')").all(room)
      })
      return out
    },
    getEmpty: (room) => Number(cronKvGet('team.chat.autonomy.cron.empty.' + room)) || 0,
    setEmpty: (room, n) => cronKvSet('team.chat.autonomy.cron.empty.' + room, n),
    claimSpawn: (room, ticket) => cronKvClaim('team.chat.autonomy.cron.spawn.' + room + '.' + ticket.id + ':' + ticket.updated_at),
    readInFlight: (room) => cronInFlightRead(room),
    markInFlight: (room, _ticket, at) => cronKvSet('team.chat.autonomy.cron.inflight.' + room, at),
    runCaptain: (room, ticket, at) => spawnHeadlessCaptain(room, ticket, at),
    markBlocked: (_room, ids) => withTeamDb((db) => {
      const t = Date.now()
      for (const id of ids) {
        db.prepare("UPDATE tickets SET status='blocked', last_error='attempts cap 2 (autonomy-cron)', updated_at=? WHERE id=? AND status IN ('queued','planning','building','review')").run(t, id)
      }
    }),
    postRoom: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    clearCronState: (room) => withTeamDb((db) => {
      db.prepare("DELETE FROM kv WHERE key LIKE 'team.chat.autonomy.cron.' || ? || '.%'").run(room)
    }),
    // HOI-57 seam 2 — cron ngủ sau disband, thức khi bump respawn (kv sống qua
    // clearCronState vì key có thêm segment 'respawn.').
    readSleepAt: (room) => Number(cronKvGet('team.chat.autonomy.cron.sleep.' + room)) || 0,
    markCronSleep: (room, at) => cronKvSet('team.chat.autonomy.cron.sleep.' + room, at),
    clearSleep: (room) => cronKvDel('team.chat.autonomy.cron.sleep.' + room),
    readRespawnBumpAt: (room) => withTeamDbVal((db) => readCronRespawnAt(db, room), 0),
    log: (m) => orca.log('[autonomy-cron] ' + m),
  })

  // HOI-44 phần 1 — health ping mỗi giờ: captain tự kiểm 5 lớp pipeline, post
  // 1 dòng `💓 pipeline: …` vào room (im lành = vẫn ping); lỗi liên tiếp 2 ping
  // cùng lớp → 1 tin khẩn CEO. Tick re dùng chung vòng tick 2s (throttle 1h/room
  // kv trong lib) — KHÔNG process mới. seamFresh = dấu hiệu lớp sống host này
  // tự quan sát (in-memory); credential probe lện orca linear (timeout 20s).
  const seamFresh = { wake: 0, tail: 0 }
  const healthPing = createHealthPing({
    readSettings: (room) => readAutonomySettings(orca.host, room),
    checks: (room) => [
      { name: 'poll', check: async () => {
        const at = autonomyPoll.lastPollAtOf()
        const age = Date.now() - (at || 0)
        return at && age < 15 * 60_000
          ? { ok: true }
          : { ok: false, reason: at ? 'poll ' + Math.round(age / 60_000) + ' phút không chạy' : 'poll chưa chạy lần nào' }
      } },
      { name: 'tail', check: async () => Date.now() - seamFresh.tail < 60_000
        ? { ok: true }
        : { ok: false, reason: 'readtail >60s không update' } },
      { name: 'wake', check: async () => Date.now() - seamFresh.wake < 60_000
        ? { ok: true }
        : { ok: false, reason: 'reprompt/watchdog seam >60s không chạy' } },
      { name: 'credential', check: () => new Promise((res) => {
        execFileCb(orcaBin(), ['linear', 'list', '--limit', '1'], { timeout: 20_000, env: orcaCliEnv() }, (e) =>
          res(e ? { ok: false, reason: 'orca linear lỗi: ' + (e.message || 'timeout 20s') } : { ok: true }))
      }) },
      { name: 'worker', check: async () => {
        let active = []
        withTeamDb((db) => {
          active = db.prepare("SELECT pane, name FROM workers WHERE room = ? AND name <> 'captain' AND ended_at IS NULL").all(room)
        })
        if (!active.length) return { ok: true, reason: '' } // không có lane sống — không gì phải giám sát
        const live = await livePanes()
        const dead = active.filter((w) => !live.has(w.pane))
        return dead.length
          ? { ok: false, reason: dead.length + '/' + active.length + ' lane pane chết (' + dead.map((w) => w.name).join(', ') + ')' }
          : { ok: true }
      } },
    ],
    kvGet: cronKvGet,
    kvSet: cronKvSet,
    kvClaim: cronKvClaim,
    postRoom: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    notify: (n) => orca.host.call('notifications.show', n),
    log: (m) => orca.log('[health-ping] ' + m),
  })

  // HOI-44 phần 2 — cam kết tự hoàn thành: router ghi cam kết captain hứa
  // "sau N phút" (kv map/room); tick 5' soi — trễ → tin "⏰ trễ X phút" (claim
  // 1 lần), quên >30' → notification nhắc CEO. Hoàn thành = tin captain sau
  // khớp token nội dung (heuristic journal-clean) → tự đóng.
  const commitmentTracker = createCommitmentTracker({
    kvGet: cronKvGet,
    kvSet: cronKvSet,
    kvClaim: cronKvClaim,
    postRoom: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    notify: (n) => orca.host.call('notifications.show', n),
    log: (m) => orca.log('[commit] ' + m),
  })

  // HOI-25 Slice 2 — pane persistence (CEO + Wakii duyệt [PLAN] 14/11):
  // captain pane chết + room còn tickets non-terminal → respawn `claude
  // --resume` (giữ context) nếu session-id còn hợp lệ, fallback wakeCaptainFor
  // (spawn mới brief hợp đồng — path team-captain-spawn hiện có). Ghi chú
  // duyệt: cron headless in-flight → SKIP (không 2 captain cùng room). Guard
  // 1 respawn/15'/room kv claim — vượt → ⚠️ nhờ Wakii can thiệp. Session-id
  // nguồn đáng tin: hook SessionStart (captain-session-reg.py) ghi kv
  // captain.session.pane.<paneKey> (ORCA_PANE_KEY = tabId:leafId); tick sync
  // sang captain.session.<room> khi captain sống. Mọi exec CLI qua
  // orcaCliEnv() — KHÔNG đụng prod.
  const claudeProjectsDir = join(process.env.CLAUDE_CONFIG_DIR || join(homeDir(), '.claude'), 'projects')
  const digTerminalHandle = (out) => {
    const dig = (o) => {
      if (typeof o === 'string') return o.startsWith('term_') ? o : null
      if (Array.isArray(o)) { for (const v of o) { const r = dig(v); if (r) return r } return null }
      if (o && typeof o === 'object') { for (const v of Object.values(o)) { const r = dig(v); if (r) return r } }
      return null
    }
    try { return dig(JSON.parse(out)) || '' } catch { return '' }
  }
  const respawnExec = (args, timeout = 30000) => new Promise((res) => {
    execFileCb(orcaBin(), args, { timeout, env: orcaCliEnv() }, (e, o) => res(e ? '' : (o || '')))
  })
  const spawnResumeCaptain = async (room, cwd, sessionId) => {
    const out = await respawnExec(['terminal', 'create', '--worktree', 'path:' + cwd,
      '--command', 'claude --resume ' + sessionId, '--json'])
    const pane = digTerminalHandle(out)
    if (!pane) return ''
    // Brief ACK fire-and-forget: chờ TUI lên (pattern wait_agent_ready của
    // team-captain-spawn — bug 1/11: prompt rơi vào shell trống khi boot chậm)
    // rồi gõ prompt ACK — resume đã có context, chỉ cần captain thức lại.
    void (async () => {
      const TUI_RE = /Claude Code|✻|╭|⏺|Esc to interrupt|no auto-accept/
      let ready = false
      for (let i = 0; i < 20 && !ready; i++) {
        const buf = await respawnExec(['terminal', 'read', '--terminal', pane], 15000)
        if (TUI_RE.test(buf.slice(-2000))) ready = true
        else await new Promise((r) => setTimeout(r, 3000))
      }
      const ack = 'Bạn vừa được RESPAWN sau crash — session cũ đã resume (claude --resume). ' +
        'ACK room #' + room + ' bằng 1 tin team-chat, rồi tiếp tục xử lý tickets room theo HEARTBEAT rule (20-30 phút 1 tin). KHÔNG chờ lệnh CEO.'
      await respawnExec(['terminal', 'send', '--terminal', pane, '--text', ack, '--enter'], 15000)
      orca.log('[respawn] room #' + room + ' resume ' + pane + (ready ? ' (TUI ready)' : ' (TUI chưa lên 60s — prompt có thể trượt)'))
    })()
    return pane
  }
  const captainRespawn = createCaptainRespawn({
    listCaptains: (room) => {
      let out = []
      withTeamDb((db) => { out = db.prepare("SELECT pane, worktree FROM workers WHERE name = 'captain' AND room = ? AND ended_at IS NULL").all(room) })
      return out
    },
    livePanes,
    hasActiveTickets: (room) => {
      let n = 0
      withTeamDb((db) => { n = db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review')").get(room).n })
      return n > 0
    },
    // Ghi chú duyệt: cron headless còn hạn (in-flight <25' hoặc spawn claim
    // <25') = đã có "captain" headless lo room → SKIP respawn.
    cronBusy: (room) => {
      let busy = false
      withTeamDb((db) => {
        const cutoff = Date.now() - 25 * 60_000
        const fl = db.prepare('SELECT value FROM kv WHERE key = ?').get('team.chat.autonomy.cron.inflight.' + room)
        if (fl && Number(fl.value) > cutoff) { busy = true; return }
        const claim = db.prepare("SELECT 1 FROM kv WHERE key LIKE 'team.chat.autonomy.cron.spawn.' || ? || '.%' AND updated_at > ? LIMIT 1").get(room, cutoff)
        busy = Boolean(claim)
      })
      return busy
    },
    readRoomSession: (room) => {
      let s = null
      withTeamDb((db) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('captain.session.' + room)
        if (row) { try { s = JSON.parse(row.value) } catch { s = null } }
      })
      return s
    },
    writeRoomSession: (room, sess) => withTeamDb((db) => {
      // HOI-57 seam 3: lane detection chạy ở watchdog rule (g) — checkTick quét
      // workers REG mỗi tick (captain chốt: kv-claim 1 lần/24h/cặp theo hired_at),
      // seam session chỉ ghi kv.
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
        .run('captain.session.' + room, JSON.stringify(sess), Date.now())
    }),
    readPaneSession: (paneKey) => {
      let s = null
      withTeamDb((db) => {
        const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('captain.session.pane.' + paneKey)
        if (row) { try { s = JSON.parse(row.value) } catch { s = null } }
      })
      return s
    },
    // paneIdentity: handle → ORCA_PANE_KEY (tabId:leafId) từ terminal list
    // (parity agent-hook: pane env ORCA_PANE_KEY = makePaneKey(tabId, leafId)).
    paneIdentity: async (handle) => {
      const out = await respawnExec(['terminal', 'list', '--json'], 15000)
      try {
        const terms = JSON.parse(out).result.terminals || []
        const hit = terms.find((t) => t.handle === handle || (handle && t.handle && (handle.startsWith(t.handle) || t.handle.startsWith(handle))))
        return hit && hit.tabId && hit.leafId ? hit.tabId + ':' + hit.leafId : null
      } catch { return null }
    },
    // Hợp lệ = transcript jsonl còn tồn tại (~/.claude/projects/<encode>/<sid>.jsonl).
    sessionValid: (sessionId, cwd) => {
      try { return existsSync(join(claudeProjectsDir, encodeCwdProject(cwd), sessionId + '.jsonl')) } catch { return false }
    },
    resolveWorktree: (room) => roomWorktreeOf(room),
    claimRespawn: (room, bucket) => cronKvClaim('captain.respawn.claim.' + room + '.' + bucket),
    claimEscalate: (room, bucket) => cronKvClaim('captain.respawn.escalate.' + room + '.' + bucket),
    endCaptainRows: (room, keepPane) => {
      let n = 0
      withTeamDb((db) => {
        n = db.prepare("UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL AND pane <> ?")
          .run(Date.now(), room, keepPane).changes
      })
      return n
    },
    // HOI-58 — upsert captain row CÓ guard flip: pane live trực room khác →
    // không flip (lib trả {ok:false}), chỉ respawn same room/stale mới đụng.
    putCaptainRow: (pane, room, worktree) => withTeamDb((db) => {
      const r = upsertCaptainRow(db, pane, room, worktree)
      if (!r.ok) orca.log('[respawn] chặn flip captain ' + pane + ': #' + r.currentRoom + ' → #' + room + ' (khoá room gốc)')
    }),
    spawnResume: (room, cwd, sessionId) => spawnResumeCaptain(room, cwd, sessionId),
    // Fallback path cũ: wakeCaptainFor (worktree → team-captain-spawn bin tự
    // brief + register; floating → agent.launchFloating + brief composer-wait).
    spawnFresh: async (room) => {
      try {
        const r = await wakeCaptainFor(room)
        return (r && r.terminalId) || (r && r.wt ? 'registered' : '')
      } catch (e) { orca.log('[respawn] spawn fresh #' + room + ' lỗi: ' + ((e && e.message) || e)); return '' }
    },
    warn: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    postRoom: (room, text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {}),
    log: (m) => orca.log('[respawn] ' + m),
  })

  const consumeOwnerSlot = createOwnerSendGate({ dupWindowMs: 3000 })
  // HOI-20 seam pollNow/stopAll (spec mission-control mục 9): panel sandbox chỉ
  // ghi key storage — main tick nhặt, dùng 1 lần (dedupe theo at) rồi clear.
  // stopAll: tắt = không hút thêm (guard enabled trong pollTick lo) + việc dở
  // hoàn tất → tickets building/review chỉ clear dispatch refs, status giữ nguyên.
  let lastPollNowAt = 0
  let lastStopAllAt = 0
  const consumeAutonomySignals = async () => {
    let force = false
    const pn = await orca.host.call('storage.get', { key: 'team.chat.autonomy.pollNow' }).catch(() => null)
    const pnVal = pn && pn.value && typeof pn.value === 'object' ? pn.value : null
    if (pnVal && pnVal.at && pnVal.at !== lastPollNowAt) {
      lastPollNowAt = pnVal.at
      force = true
      orca.log('[autonomy] pollNow room=' + (pnVal.room || '?') + ' — bỏ throttle 1 tick')
    }
    if (pnVal) await orca.host.call('storage.set', { key: 'team.chat.autonomy.pollNow', value: null }).catch(() => {})
    const sa = await orca.host.call('storage.get', { key: 'team.chat.autonomy.stopAll' }).catch(() => null)
    const saVal = sa && sa.value && typeof sa.value === 'object' ? sa.value : null
    if (saVal && saVal.at && saVal.at !== lastStopAllAt) {
      lastStopAllAt = saVal.at
      const room = saVal.room || ''
      let marked = 0
      if (room) withTeamDb((db) => { marked = stopActiveTickets(db, room) })
      orca.log('[autonomy] stopAll room=' + room + ' — clear dispatch refs ' + marked + ' ticket')
    }
    if (saVal) await orca.host.call('storage.set', { key: 'team.chat.autonomy.stopAll', value: null }).catch(() => {})
    return force
  }
  let lastTailLen = -1
  let lastTailSig = ''
  let lastRoomsSig = ''
  let lastRoomsSyncAt = 0
  let roomsEmptyLogged = false
  let roomsPubLogged = false
  let roomsPubHadValue = false
  let roomsTickLogged = 0
  let roomsSigLastLogged = ''
  let lastPageResSig = ''
  let lastSearchResSig = ''
  // Captain luôn online (Wakii ruling 1/11): poller là router — mọi tin của
  // Owner/@captain được ACK ngay vào room + chuyển tiếp vào terminal Captain
  // (claude thật) nếu đã cấu hình storage 'team.captain.terminal' = handle.
  let lastRoomCmdAt = 0
  let lastCaptainCmdAt = 0
  let captainSeenAt = Date.now()
  let lastOwnerCommandAt = 0
  let stalledNotified = false
  let lastCaptainSig = ''
  let lastHealthSig = ''
  // Room info evidence (Wakii 07/11 — F): Captain ghi ~/.claude/chat/room-info/<room>.json
  // (format kit/lib/room-info.mjs công bố — đọc tolerant: ảnh mới nhất lấy
  // screenshot.path hoặc latestMedia[0], đường ~ mở rộng về home). Panel không
  // đọc được file → worker publish slot meta 'team.chat.roomInfo' + slot ảnh
  // chunked 'team.chat.roomInfo.img.<room>[.k]' (dataUrl base64; slot host cap
  // 256KB — mẫu team.chat.img.*). Re-publish chỉ khi mtime+size đổi; slot room
  // biến mất được xoá (storage total cap 5MB).
  const roomInfoState = { lastMetaSig: '', pubImg: {} } // pubImg[room] = { sig, chunks }
  const MEDIA_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }
  const MEDIA_CHUNK_CHARS = 240000
  const MEDIA_MAX_FILE_BYTES = 900 * 1024
  const roomInfoMediaPath = (info) => {
    const raw = info && info.screenshot && info.screenshot.path
      ? String(info.screenshot.path)
      : (info && Array.isArray(info.latestMedia) && info.latestMedia.length ? String(info.latestMedia[0]) : '')
    if (!raw) return ''
    let p = raw
    if (p === '~') p = homeDir()
    else if (p.startsWith('~/')) p = join(homeDir(), p.slice(2))
    else if (!p.startsWith('/')) p = join(chatDir, p)
    return p
  }
  const roomInfoAt = (info, fallbackMs) => {
    const t = info && info.screenshot && info.screenshot.capturedAt ? Date.parse(info.screenshot.capturedAt)
      : info && info.updatedAt ? Date.parse(info.updatedAt) : NaN
    return Number.isNaN(t) ? fallbackMs : t
  }
  const publishRoomInfo = async (roomSet) => {
    const infoByRoom = {}
    for (const r of roomSet) {
      let info = null
      try { info = JSON.parse(await readFile(join(chatDir, 'room-info', r + '.json'), 'utf8')) } catch { /* room chưa có evidence */ }
      if (!info || typeof info !== 'object' || Array.isArray(info)) continue
      const p = roomInfoMediaPath(info)
      if (!p) continue
      let st = null
      try { st = await stat(p) } catch { continue }
      if (!st.isFile()) continue
      infoByRoom[r] = { path: p, at: roomInfoAt(info, Math.round(st.mtimeMs)), mtime: Math.round(st.mtimeMs), size: st.size }
    }
    const metaSig = JSON.stringify(infoByRoom)
    if (metaSig !== roomInfoState.lastMetaSig) {
      roomInfoState.lastMetaSig = metaSig
      await orca.host.call('storage.set', { key: 'team.chat.roomInfo', value: infoByRoom }).catch(() => {})
    }
    for (const [r, meta] of Object.entries(infoByRoom)) {
      const sig = meta.mtime + ':' + meta.size
      const pub = roomInfoState.pubImg[r]
      if (pub && pub.sig === sig) continue
      const mime = MEDIA_MIME[extname(meta.path).toLowerCase()]
      let b64 = ''
      if (mime && meta.size > 0 && meta.size <= MEDIA_MAX_FILE_BYTES) {
        try { b64 = (await readFile(meta.path)).toString('base64') } catch { /* đọc lỗi → thử lại lần sau */ }
      }
      const chunks = b64 ? Math.ceil(b64.length / MEDIA_CHUNK_CHARS) : 0
      await orca.host.call('storage.set', { key: 'team.chat.roomInfo.img.' + r, value: { at: meta.at, path: meta.path, mime: mime || '', chunks: chunks } }).catch(() => {})
      for (let k = 0; k < chunks; k++) {
        await orca.host.call('storage.set', { key: 'team.chat.roomInfo.img.' + r + '.' + k, value: { part: b64.slice(k * MEDIA_CHUNK_CHARS, (k + 1) * MEDIA_CHUNK_CHARS) } }).catch(() => {})
      }
      for (let k = chunks; k < (pub ? pub.chunks : 0); k++) {
        await orca.host.call('storage.delete', { key: 'team.chat.roomInfo.img.' + r + '.' + k }).catch(() => {})
      }
      roomInfoState.pubImg[r] = { sig: b64 ? sig : sig + ':skip', chunks: chunks }
    }
    for (const old of Object.keys(roomInfoState.pubImg)) {
      if (!infoByRoom[old]) {
        const gone = roomInfoState.pubImg[old]
        delete roomInfoState.pubImg[old]
        await orca.host.call('storage.delete', { key: 'team.chat.roomInfo.img.' + old }).catch(() => {})
        for (let k = 0; k < gone.chunks; k++) {
          await orca.host.call('storage.delete', { key: 'team.chat.roomInfo.img.' + old + '.' + k }).catch(() => {})
        }
      }
    }
  }
  // Room status C/D/E (lane UI 08/11): slot 'team.chat.roomStatus' — (c) linear
  // (kit/lib/linear-state — fail-open; lib chỉ cache thành công nên throttle tự
  // 60s tránh spawn mỗi tick khi Linear lỗi), (d) mindmap (kit/lib/mindmap-parse —
  // path rooms meta DB, tương đối ghép worktree room), (e) tcGate (room-info
  // JSON). Slot media 'team.chat.roomInfo' ở trên giữ nguyên.
  const roomStatusState = { lastSig: '', linearTry: {} }
  const linearIdentifierOf = (v) => {
    const s = v && typeof v === 'object' ? (v.identifier || v.key || '') : v
    if (typeof s !== 'string') return ''
    const m = s.match(/([A-Z][A-Z0-9]+-\d+)/)
    return m ? m[1] : ''
  }
  const MINDMAP_MAX_NODES = 400
  const capMindmapTree = (node, counter) => {
    if (!node || counter.n >= MINDMAP_MAX_NODES) return null
    counter.n++
    return { text: node.text, depth: node.depth, children: (node.children || []).map((c) => capMindmapTree(c, counter)).filter(Boolean) }
  }
  // HOI-20 dropdown catalog (spec hoi20-dropdown-catalog.md): panel sandbox
  // không gọi Linear được — main fetch project list + team states (adapter CLI
  // thật) throttle 30' (rate-limit) hoặc force qua key team.chat.autonomy.catalogReq,
  // rồi attach field catalog vào slot team.chat.roomStatus từng room. Lỗi fetch
  // → giữ catalog cũ + lastError, không crash.
  const CATALOG_TTL = 30 * 60_000
  const catalogState = { data: null, at: 0, reqAt: 0, fetching: false }
  const publishAutonomyCatalog = async () => {
    const req = await orca.host.call('storage.get', { key: 'team.chat.autonomy.catalogReq' }).catch(() => null)
    const reqVal = req && req.value && typeof req.value === 'object' ? req.value : null
    const force = !!(reqVal && reqVal.at && reqVal.at !== catalogState.reqAt)
    if (force) catalogState.reqAt = reqVal.at
    const fresh = catalogState.data && catalogState.data.lastError == null && (Date.now() - catalogState.at) < CATALOG_TTL
    if (!force && fresh) return
    if (catalogState.fetching) return
    catalogState.fetching = true
    try {
      const projects = await autonomyAdapters.linear.listProjects()
      const teamKey = projects[0] && projects[0].teamKeys && projects[0].teamKeys[0] ? projects[0].teamKeys[0] : ''
      const states = await autonomyAdapters.linear.listStates(teamKey)
      // publish states {id:<name>, name:<name>} — settings stateIds lưu NAME
      // (list output không có state UUID dùng được); UUID cũ → không match, không crash
      catalogState.data = normalizeCatalog(projects, catalogStatesAsNames(states), Date.now())
      catalogState.at = Date.now()
      await orca.host.call('storage.set', { key: 'team.chat.autonomy.catalogReq', value: null }).catch(() => {})
    } catch (e) {
      orca.log('[autonomy-catalog] fetch lỗi: ' + ((e && e.message) || e))
      // giữ catalog cũ — chỉ gắn lastError (panel hiện kèm thời điểm fetch)
      const prev = catalogState.data || { projects: [], states: [], fetchedAt: 0 }
      catalogState.data = { ...prev, lastError: String((e && e.message) || e) }
      catalogState.at = Date.now() // chặn fetch-storm mỗi tick khi CLI lỗi
    } finally { catalogState.fetching = false }
  }
  const publishRoomStatus = async (roomSet, roomsReg) => {
    const byRoom = {}
    // Nguồn passthrough đọc 1 lần mỗi tick: allowlist override runtime hoặc mặc định; cache raw theo path đã resolve.
    let allow = ROOM_STATUS_ALLOWLIST_DEFAULT
    try { allow = JSON.parse(await readFile(join(chatDir, 'room-status-allowlist.json'), 'utf8')) } catch { /* không có override — dùng mặc định */ }
    const rawCache = {}
    const readRaw = (p) => {
      if (!(p in rawCache)) { try { rawCache[p] = readFileSync(p, 'utf8') } catch { rawCache[p] = null } }
      return rawCache[p]
    }
    for (const r of roomSet) {
      const meta = (roomsReg && roomsReg[r]) || {}
      const infoPath = join(chatDir, 'room-info', r + '.json')
      let info = null
      const rawInfo = readRaw(infoPath)
      if (rawInfo != null) { try { info = JSON.parse(rawInfo) } catch { /* room chưa có room-info */ } }
      // (c) Linear: issue id ưu tiên room meta, fallback room-info JSON
      const issueId = linearIdentifierOf(meta.linearIssue) || (info ? linearIdentifierOf(info.linearIssue) : '')
      let lin = null
      if (issueId) {
        const t = roomStatusState.linearTry[issueId]
        if (t && Date.now() - t.at < 60_000 && t.value.state === 'unavailable') lin = t.value
        else { lin = linearState(issueId); roomStatusState.linearTry[issueId] = { at: Date.now(), value: lin } }
      }
      // (d) Mindmap: path room meta, tương đối → ghép worktree room
      let mm = null
      const mmRaw = meta.mindmap || (info && info.mindmap && info.mindmap.path) || ''
      if (mmRaw) {
        let p = String(mmRaw)
        if (!p.startsWith('/') && !/^[A-Za-z]:[\\/]/.test(p)) p = join(meta.worktree || '', p)
        const tree = parseMindmap(p)
        if (tree) mm = { path: p, tree: capMindmapTree(tree, { n: 0 }) }
      }
      // (e) tcGate: Captain heartbeat ghi room-info JSON
      const g = info && info.tcGate && typeof info.tcGate === 'object' ? info.tcGate : null
      const tcGate = g ? { state: String(g.state ?? g.status ?? ''), commit: String(g.commit ?? g.baseline ?? ''), at: String(g.at ?? g.checkedAt ?? '') } : null
      // (f) passthrough allowlist (CEO duyệt mục 2): field object từ nguồn cấu
      // hình merge thẳng vào slot — mặc định room-info/<room>.json field release.
      const pass = roomStatusPassthrough(allow, r, readRaw, chatDir)
      // (h) Header countdown (CEO 14/11): field autonomy + lastPollAt (throttle
      // poll toàn cục — mọi room chung 1 mốc, đúng với bản chất đếm ngược tới
      // lần fetch kế). Đặt SAU ...pass để không bị passthrough đè mất lastPollAt.
      // Fix bug nền (CEO 14/11): room có settings autonomy (storage) → attach
      // field bất kể lastPollAt=0 — chip/countdown đúng ngay từ lúc bật.
      const stAu = await readAutonomySettings(orca.host, r).catch(() => null)
      const auHasSettings = !!(stAu && (stAu.enabled === true || stAu.taskSource.projectId
        || (Array.isArray(stAu.taskSource.stateIds) && stAu.taskSource.stateIds.length > 0)))
      // HOI-21 slice 3+4: extras drill-down — tickets room (mọi state, mới nhất
      // trước, cap 20) + 5 tin 🔄 poll gần nhất + counter rate-limit toàn cục
      // (poll lib reset khi fetch OK). DB hỏng → mảng rỗng, không giết tick.
      let auTickets = []
      let auPollMsgs = []
      withTeamDb((db) => {
        auTickets = db.prepare('SELECT id, identifier, title, status, dispatch_id, attempts, last_error FROM tickets WHERE room = ? AND archived_at = 0 ORDER BY created_at DESC LIMIT 20').all(r)
        // Cửa sổ 24h + idx_msg_room_ts — không quét toàn bộ messages mỗi tick 2s.
        auPollMsgs = recentPollMessages(db, r, { sinceMs: Date.now() - 24 * 60 * 60_000, limit: 5 })
      })
      const auExtras = { tickets: auTickets, polls: auPollMsgs, rateLimit: autonomyPoll.rateLimitOf() }
      const auField = autonomyFieldWithLastPoll(pass && pass.autonomy, autonomyPoll.lastPollAtOf(), auHasSettings ? stAu : null, auExtras)
      // (g) HOI-20 catalog: field catalog (workspace-wide) attach mọi room —
      // panel dropdown project/states đọc từ đây.
      const cat = catalogState.data && typeof catalogState.data === 'object' ? catalogState.data : null
      if (lin || mm || tcGate || pass || cat || auField) byRoom[r] = { linear: lin, mindmap: mm, tcGate: tcGate, ...pass, ...(auField ? { autonomy: auField } : {}), ...(cat ? { catalog: cat } : {}) }
    }
    const sig = JSON.stringify(byRoom)
    if (sig !== roomStatusState.lastSig) {
      roomStatusState.lastSig = sig
      await orca.host.call('storage.set', { key: 'team.chat.roomStatus', value: byRoom }).catch(() => {})
    }
  }
  // HOI-43 — room briefing ≤1 phút sau trigger. Trigger soi trong lib (worker
  // mới hired / tin "briefing"); kv `briefing:<room>:last` là mốc chống lặp —
  // post xong mới cập nhật mốc → append fail thì tick kế tự post lại (tin
  // onboarding quan trọng hơn dedupe khi DB/append hỏng).
  const lastBriefingCheckAt = new Map()
  const briefingTick = async (room) => {
    let card = ''
    withTeamDb((db) => {
      const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('briefing:' + room + ':last')
      const last = row ? Number(row.value) || 0 : 0
      if (!briefingDue(db, room, last)) return
      card = renderBriefing(collectBriefing(db, room))
    })
    if (!card) return
    await appendLine({ from: 'system', role: 'system', channel: room, text: card })
    withTeamDb((db) => db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run('briefing:' + room + ':last', String(Date.now()), Date.now()))
    orca.log('[briefing] room #' + room + ' đã post tin onboarding')
  }

  const tick = async () => {
    try {
      await consumeOwnerSlot(orca)
      // HOI-59 SF-3 — builtin host flip: ORCA_TEAM_CHAT_BUILTIN=1 → wake/watchdog/
      // captain-respawn/autonomy poll+cron chạy ở worker thread builtin
      // (src/main/team-chat/team-chat-worker-autonomy.ts). Plugin CHỈ bỏ đúng
      // các consumer đó; kv claim keys 2 bên giống hệt → không double-spawn.
      const builtinAutonomy = process.env.ORCA_TEAM_CHAT_BUILTIN === '1'
      // Wake Captain từ panel settings: spawn terminal claude gắn worktree của room.
      // Worker không có API tạo terminal nhưng CÓ child_process + ORCA_BIN (app
      // inject) → chạy bin team-captain-spawn của kit.
      const cc = await orca.host.call('storage.get', { key: 'team.chat.captainCmd' }).catch(() => null)
      const ccReq = cc && cc.value
      if (ccReq && typeof ccReq === 'object' && ccReq.at && ccReq.at !== lastCaptainCmdAt
          && builtinAutonomy && ccReq.action === 'wake') {
        // Builtin chạy → nhả lệnh wake cho builtin consume + clear slot; plugin
        // CHỈ đánh dấu `at` (không reprocess) rồi chạy tiếp phần tick còn lại.
        lastCaptainCmdAt = ccReq.at
      } else if (ccReq && typeof ccReq === 'object' && ccReq.at && ccReq.at !== lastCaptainCmdAt
          && (ccReq.action === 'wake' || ccReq.action === 'adopt' || ccReq.action === 'release')) {
        lastCaptainCmdAt = ccReq.at
        const room = ccReq.room || 'general'
        orca.log('[wake] nhận lệnh wake room=' + room)
        if (ccReq.action !== 'wake') {
          // Adopt/release điều phối registration thuần (DB workers) — không cần spawn:
          // Wakii chọn terminal đang sống làm Captain, hoặc gỡ Captain hiện tại.
          void (async () => {
            try {
              let reg = await loadReg()
              // Chỉ gỡ captain của room trong lệnh — gỡ hết mọi room làm captain
              // room cũ mất registration rồi trỏ về captain room khác (bug 8/11).
              for (const pane of Object.keys(reg).filter((p) => reg[p] && reg[p].name === 'captain' && (reg[p].room || 'general') === room)) delete reg[pane]
              let note = ''
              if (ccReq.action === 'adopt' && /^term_[A-Za-z0-9-]+$/.test(ccReq.pane || '')) {
                let wt = ''
                try {
                  const rooms = await loadRooms()
                  wt = (rooms[room] && rooms[room].worktree) || ''
                } catch { /* rooms DB chưa có */ }
                // HOI-58 — registration pane khoá room gốc: pane live trực room
                // khác → TỪ CHỐI adopt (không flip room, không đụng REG); CEO
                // release 🔓 room cũ trước.
                let flip = { ok: true }
                try { flip = withTeamDbVal((db) => guardPaneRoomFlip(db, ccReq.pane, room), { ok: true }) }
                catch (e) { orca.log('[adopt] guard lỗi: ' + ((e && e.message) || e)) }
                if (!flip.ok) {
                  note = '⛔ Adopt từ chối: ' + ccReq.pane + ' đang trực #' + flip.currentRoom + ' (registration live) — release 🔓 room #' + flip.currentRoom + ' trước khi adopt sang #' + room + '.'
                  orca.log('[adopt] chặn flip room ' + ccReq.pane + ': #' + flip.currentRoom + ' → #' + room)
                } else {
                  reg[ccReq.pane] = { name: 'captain', worktree: wt, task: '', run: '', repo: 'team', room, at: Date.now() }
                  note = '🤝 Captain mới #' + room + ': ' + ccReq.pane + (wt ? ' — worktree ' + wt : '')
                  // GỬI BRIEF vào terminal (Wakii bug 3/11: adopt chỉ đăng ký mà
                  // không phân vai — terminal không biết mình là captain)
                  const orcaBin2 = process.env.ORCA_BIN || 'orca'
                  const cl = claudeRoot()
                  const brief = 'Bạn được Wakii chỉ định làm CAPTAIN trực room #' + room + ' của Wakii team. HỢP ĐỒNG ĐẦY ĐỦ: ' + cl + '/agents/captain.md — đọc NGAY (CHAT STYLE · PHÂN CÔNG cứng · Verify-first · Cleanup-on-done · Commit hygiene cấm trailer AI · HEARTBEAT · DISPATCH=CÓ CHỨNG CỨ · JOURNAL · BẢN GHẾ 6 chỗ). Mọi trả lời PHẢI kèm --channel ' + room + '. Điều phối: ' + cl + '/bin/team-orch (feature-open/worker-start/gate-resolve/cleanup). Ngữ cảnh: ' + cl + '/bin/team-chat read --last 15 --channel ' + room + '. Journal: ' + cl + '/chat/notes/' + room + '.md. Worktree: ' + wt + '. Xác nhận bằng 1 tin team-chat (CHAT STYLE, vào room #' + room + ') rồi nằm chờ lệnh Wakii.'
                  execFileCb(orcaBin2, ['terminal', 'send', '--terminal', ccReq.pane, '--text', brief, '--enter'], { timeout: 15000, env: orcaCliEnv() }, () => {})
                }
              } else {
                // HOI-58 — release 🔓 phải end row DB captain của room (lối thoát
                // của guard flip): không thì pane bị khoá room cũ đến 24h.
                try { withTeamDb((db) => releaseCaptainRows(db, room)) }
                catch (e) { orca.log('[release] end row captain lỗi: ' + ((e && e.message) || e)) }
                note = '🔓 Released Captain #' + room + ' — bấm 🔔 hoặc gửi tin để tự đánh thức.'
              }
              await saveReg(reg)
              invalidateAliveCache()
              await appendLine({ from: 'system', role: 'system', channel: room, text: note }).catch(() => {})
            } catch (e) { orca.log('[adopt] lỗi: ' + (e && e.message || e)) }
          })()
          await orca.host.call('storage.set', { key: 'team.chat.captainCmd', value: null }).catch(() => {})
          return
        }
        void (async () => {
          // Kết quả 🔔 phải hiện NGAY trong room: notification hệ thống dễ bị
          // tắt/Focus che → CEO bấm xong tưởng nút chết.
          const say = (text) => appendLine({ from: 'system', role: 'system', channel: room, text }).catch(() => {})
          try {
            // Alive-check (registration + terminal list — floating terminal CÓ
            // trong unscoped terminal list): Captain còn sống → no-op.
            const entries = await captainEntries()
            const live = await livePanes()
            const alive = entries.find((c) => c.room === room && live.has(c.pane))
            if (alive) {
              orca.log('[wake] captain #' + room + ' còn sống (' + alive.pane + ') — no-op')
              say('🔔 Captain #' + room + ' đang online — không spawn thêm.')
              await orca.host.call('notifications.show', {
                title: 'Wakii Team — Captain đang online',
                body: 'Captain #' + room + ' còn sống — không spawn thêm.'
              }).catch(() => {})
              return
            }
            const r = await wakeCaptainFor(room)
            if (!r) {
              say('🔔 Captain #' + room + ' đang được đánh thức — bỏ qua lệnh trùng.')
              await orca.host.call('notifications.show', {
                title: 'Wakii Team — đang đánh thức',
                body: 'Captain #' + room + ' đang được đánh thức — bỏ qua lệnh trùng.'
              }).catch(() => {})
              return
            }
            if (r.error) {
              say('⚠ 🔔 Đánh thức Captain #' + room + ' THẤT BẠI (worktree ' + r.wt + '): ' + r.error)
              return
            }
            if (r.floating) {
              say('🔔 Đã đánh thức Captain #' + room + ' trong Floating Workspace — chờ captain ACK (~1 phút).')
              await orca.host.call('notifications.show', {
                title: 'Wakii Team — Captain đã online',
                body: 'Captain #' + room + ' nổi trong Floating Workspace (room không worktree) — không cần kéo tay.'
              }).catch(() => {})
            } else {
              say('🔔 Đã đánh thức Captain #' + room + ' trong worktree ' + r.wt + ' — chờ captain ACK (~1 phút).')
              await orca.host.call('notifications.show', {
                title: 'Wakii Team — Captain đã online',
                body: 'Terminal Captain gắn worktree ' + r.wt + ' (room #' + room + '). Kéo tab vào floating workspace nếu muốn — router theo handle.'
              }).catch(() => {})
            }
          } catch (e) {
            orca.log('[wake] lỗi: ' + ((e && e.message) || e))
            say('⚠ 🔔 Đánh thức Captain #' + room + ' lỗi: ' + ((e && e.message) || e))
          }
        })()
        await orca.host.call('storage.set', { key: 'team.chat.captainCmd', value: null }).catch(() => {})
      }
      // Room commands từ panel settings: close (🔒 giữ lịch sử) / delete (xoá tab + purge tin)
      const rc = await orca.host.call('storage.get', { key: 'team.chat.roomCmd' }).catch(() => null)
      const rcReq = rc && rc.value
      if (rcReq && typeof rcReq === 'object' && rcReq.at && rcReq.at !== lastRoomCmdAt && rcReq.room) {
        lastRoomCmdAt = rcReq.at
        try {
          await mkdir(chatDir, { recursive: true })
          let rooms = await loadRooms()
          if (rcReq.action === 'create') {
            let room = String(rcReq.room || '').toLowerCase()
            const repo = String(rcReq.repo || 'team').toLowerCase()
            room = String(room).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
            if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(room)) throw new Error('tên room không hợp lệ (sau chuẩn hoá vẫn rỗng — dùng ký tự a-z 0-9)')
            if (rooms[room] && rooms[room].status !== 'deleted') throw new Error('room #' + room + ' đã tồn tại')
            const feature = room.includes('-') ? room.split('-').slice(1).join('-') : room
            rooms[room] = { feature, repo, run: '', status: 'open', createdAt: Date.now() }
            await saveRooms(rooms)
            lastTailLen = -1 // ép publish tabs mới
            appendLine({ from: 'captain', role: 'captain', channel: room,
              text: '🏁 Room #' + room + ' mở — đang tạo worktree cho room…' }).catch(() => {})
            // Wakii ruling: 1 room = 1 worktree = 1 captain; workers dùng CHUNG
            // worktree room (chỉ tách khi bắt buộc). Worktree/captain fail không
            // chặn room (linh hoạt không block) — báo vào room để Wakii biết.
            void (async () => {
              try {
                const orcaCli = process.env.ORCA_BIN || 'orca'
                // resolve repo path từ worktree list (match tên repo)
                let repoPath = ''
                try {
                  const out = await new Promise((res) => execFileCb(orcaCli, ['worktree', 'list', '--json'], { timeout: 15000, env: orcaCliEnv() }, (e, o) => res(e ? '' : o)))
                  if (out) {
                    const wts = JSON.parse(out).result.worktrees.map((w) => String(w.path || '').replace(/\\/g, '/'))
                    // repo khớp tên → dùng; 'team' (bỏ trống) KHÔNG match mù theo
                    // substring nữa mà rơi về worktree project đang hoạt động
                    // (currentPath từ publishProjects) — hết cảnh wts[0] trỏ
                    // nhầm project khác với project Wakii đang đứng (2/11).
                    const matched = wts.find((p) => p.endsWith('/' + repo))
                      || (repo && repo !== 'team' ? wts.find((p) => p.includes(repo)) : '')
                    let curWt = ''
                    try {
                      const pj = await orca.host.call('storage.get', { key: 'team.chat.projects' }).catch(() => null)
                      const cp = pj && pj.value && pj.value.currentPath
                      if (cp) curWt = String(cp).replace(/\\/g, '/')
                    } catch { /* slot best-effort */ }
                    repoPath = matched || (curWt && wts.find((p) => p === curWt)) || wts[0] || ''
                  }
                } catch { /* list fail */ }
                let wtPath = ''
                if (repoPath) {
                  try {
                    // Branch mặc định của CLI là <branch-đang-đứng>/<tên> — repo có
                    // branch gốc dạng wakii-dev/main thì git cấm tạo wakii-dev/<tên>
                    // (ref conflict). Room dùng format chuẩn của repo: features/<feature>.
                    const out = await new Promise((res) => execFileCb(orcaCli, ['worktree', 'create', '--repo', 'path:' + repoPath, '--name', feature, '--branch', 'features/' + feature, '--no-parent', '--json'], { timeout: 60000, env: orcaCliEnv() }, (e, o, se) => {
                      if (e) orca.log('[create-room] worktree create lỗi: ' + String(se || e.message || '').split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300))
                      res(e ? '' : o)
                    }))
                    if (out) {
                      try { wtPath = JSON.parse(out).result.worktree.path || '' } catch { wtPath = '' }
                    }
                  } catch { /* create fail */ }
                }
                const roomsNow = await loadRooms()
                if (roomsNow[room]) { roomsNow[room].worktree = wtPath; await saveRooms(roomsNow) }
                appendLine({ from: 'system', role: 'system', channel: room,
                  text: wtPath ? '📁 Worktree room: ' + wtPath + ' — captain + workers đều làm ở đây.'
                    : '⚠ Chưa tạo được worktree (repo "' + repo + '" chưa mở trong app?). Room chat vẫn dùng được; mở repo rồi tạo lại metadata worktree trong ⋮.' }).catch(() => {})
                // captain trực room, đứng trên worktree room
                if (wtPath) {
                  const spawnBin = resolveClaudePath(join('bin', 'team-captain-spawn'))
                  execFileCb(winBashBin(), [spawnBin, '--room', room, '--repo', 'path:' + wtPath], { timeout: 120000, env: captainSpawnEnv() }, (e) => {
                    if (e) orca.log('[wake] spawn captain #' + room + ' lỗi: ' + ((e && e.message) || e))
                  })
                }
              } catch (e) { orca.log('[create-room] lỗi: ' + (e && e.message || e)) }
            })()
          } else if (rcReq.action === 'update') {
            // Metadata room do Wakii định nghĩa trong settings: name/description/
            // worktree/ticket/files/artifacts/plan/mindmap/linearIssue (ruling Wakii 06/11: 1 room ↔ 1 issue)…
            const meta = (rcReq.meta && typeof rcReq.meta === 'object') ? rcReq.meta : {}
            if (!rooms[rcReq.room]) rooms[rcReq.room] = { feature: rcReq.room, status: 'open', createdAt: Date.now() }
            for (const k of ['name', 'description', 'worktree', 'ticket', 'linearIssue', 'files', 'artifacts', 'plan', 'mindmap', 'repo', 'run']) {
              if (meta[k] !== undefined) rooms[rcReq.room][k] = String(meta[k]).slice(0, 2000)
            }
            await saveRooms(rooms)
          } else if (rcReq.action === 'close' || rcReq.action === 'open') {
            if (rooms[rcReq.room]) rooms[rcReq.room].status = rcReq.action === 'close' ? 'closed' : 'open'
            await saveRooms(rooms)
          } else if (rcReq.action === 'delete') {
            // CEO 10/11: xoá room = XOÁ HOÀN TOÀN — xoá messages + xoá row room
            // (không soft-delete), rồi close settings panel phía panel tự làm.
            withTeamDb((db) => deleteRoomHard(db, rcReq.room))
            delete rooms[rcReq.room]
            await saveRooms(rooms)
          } else if (rcReq.action === 'purgeMessages') {
            withTeamDb((db) => deleteRoomMessages(db, rcReq.room))
            lastTailLen = -1
          }
        } catch (e) { orca.log('[room-cmd] lỗi: ' + (e && e.message || e)) }
        // Luôn ép publish lại tail+rooms — close/open không đổi độ dài tail nên
        // không được ràng vào điều kiện đó (bug 'nút không phản hồi' Wakii bắt).
        lastTailLen = -1
        await orca.host.call('storage.set', { key: 'team.chat.roomCmd', value: null }).catch(() => {})
      }
      // Xoá worktree = xoá room: room chưa deleted mà worktree bind đã biến mất
      // khỏi đĩa → mark deleted, tab biến mất ở lần publish kế. Chỉ quét path
      // local (drive Windows hoặc POSIX tuyệt đối) — remote/SSH không tồn tại
      // cục bộ, không đánh giá được.
      try {
        const roomsReg = await loadRooms()
        let dirty = false
        for (const [id, m] of Object.entries(roomsReg)) {
          if (!m || m.status === 'deleted') continue
          const wtPath = String(m.worktree || '')
          if (!wtPath || !/^(?:[a-zA-Z]:[\\/]|\/)/.test(wtPath)) continue
          if (!existsSync(wtPath)) { roomsReg[id].status = 'deleted'; roomsReg[id].deletedAt = Date.now(); dirty = true }
        }
        if (dirty) {
          await saveRooms(roomsReg)
          lastTailLen = -1
        }
      } catch { /* best-effort */ }
      // planRoomSync BỎ (CEO 10/11): room chỉ tạo khi CEO tạo tường minh
      // (Create Team Room / ＋) — không tự sweep worktree → room.
      // lastRoomsSyncAt giữ để không vỡ state các seam khác.
      // readTail trong try riêng (3/11: error từ router/send nuốt block →
      // tail không update → Wakii không send/nhận được chat)
      let tail = []
      try { tail = readTailFromDb(); seamFresh.tail = Date.now() } catch { /* best-effort */ }
      // So LAST LINE thay vì length (bug 2/11: bus > 200 dòng → readTail cap 200
      // → length không bao giờ đổi → panel đứng hình từ khi bus đầy).
      const lastSig = tail.length ? String(JSON.parse(tail[tail.length - 1]).at || 0) + ':' + String(JSON.parse(tail[tail.length - 1]).from || '') : ''
      if (lastSig !== lastTailSig || tail.length !== lastTailLen) {
        lastTailLen = tail.length
        lastTailSig = lastSig
        // log thay vì nuốt (bug 8/11: tail vượt cap slot 256KB bị host từ chối
        // âm thầm suốt 4 tiếng, panel đứng hình không ai biết tại sao)
        await orca.host.call('storage.set', { key: 'team.chat.tail', value: JSON.parse(JSON.stringify(tail)) }).catch((e) => orca.log('[tail] publish bị host từ chối: ' + ((e && (e.message || e.error || e)) || e)))
      }
      // Room list cho panel tabs: DB rooms + mọi channel trong tail — publish
      // theo sig RIÊNG (bug 10/11: slot team.chat.rooms stale sau restart vì
      // rooms đổi khi tail đứng im). Chạy ngay tick đầu (list rỗng vẫn publish).
      let rooms = {}
      let roomsLoadOk = false
      try {
        rooms = await loadRooms()
        roomsLoadOk = true
        if (!Object.keys(rooms).length && !roomsEmptyLogged) {
          roomsEmptyLogged = true
          orca.log('[rooms] loadRooms trả rỗng — db=' + defaultDbPath() + ' (DB thật rỗng hay đọc nhầm file, soi log [team-db] FAIL)')
        }
      } catch (e) {
        roomsLoadOk = false
        orca.log('[rooms] loadRooms lỗi: ' + ((e && e.message) || e))
      }
      const seen = new Map()
      for (const line of tail) {
        try {
          const m = JSON.parse(line)
          if (m.channel) seen.set(m.channel, (seen.get(m.channel) || 0) + 1)
        } catch { /* skip dòng hỏng */ }
      }
      const list = [...new Set([...Object.keys(rooms), ...seen.keys()])]
        .filter((c) => c === 'general'
          ? !(rooms[c] && rooms[c].status === 'deleted')
          : rooms[c] && rooms[c].status === 'open') // tab chỉ cho room mở + general; channel lạ không tạo tab (tin còn trong log)
        .map((c) => ({
          id: c,
          status: rooms[c] ? rooms[c].status : 'open',
          feature: rooms[c] ? rooms[c].feature : null,
          run: rooms[c] ? rooms[c].run : null,
          meta: rooms[c] || null,
          msgs: seen.get(c) || 0,
          lastAt: Math.max(...tail.filter((l) => { try { return JSON.parse(l).channel === c } catch { return false } }).map((l) => { try { return JSON.parse(l).at } catch { return 0 } }), 0)
        }))
        .sort((a, b) => (a.id === 'general' ? -1 : b.id === 'general' ? 1 : b.lastAt - a.lastAt))
      {
        // Debug publish gate (blocker 11/11): 3 tick đầu + khi gate đổi — thấy
        // rooms nguồn nào, sig gì, vì sao publish/nhảy cóc.
        if (roomsTickLogged < 3 || roomsSigLastLogged !== JSON.stringify(list)) {
          roomsTickLogged++
          roomsSigLastLogged = JSON.stringify(list)
          orca.log('[rooms] tick ' + roomsTickLogged + ': roomsDB=' + Object.keys(rooms).length + ' ok=' + roomsLoadOk + ' tail=' + tail.length + ' list=' + list.length + ' sig=' + (roomsSigLastLogged.slice(0, 40)) + ' last=' + (lastRoomsSig.slice(0, 40)) + ' hadValue=' + roomsPubHadValue)
        }
        if (!roomsLoadOk && roomsPubHadValue) {
          // loadRooms lỗi — GIỮ slot tốt cuối, không publish list cụt đè panel
          orca.log('[rooms] skip publish — loadRooms lỗi, giữ slot tốt cuối')
        } else {
          const roomsSig = JSON.stringify(list)
          if (roomsSig !== lastRoomsSig) {
            lastRoomsSig = roomsSig
            if (!roomsPubLogged) {
              roomsPubLogged = true
              roomsPubHadValue = list.length > 0
              orca.log('[rooms] publish đầu — dbPath=' + defaultDbPath() + ' rooms từ DB=' + Object.keys(rooms).length + ' list=' + list.length + ' wt=' + list.filter((r) => r.meta && r.meta.worktree).length)
            }
            await orca.host.call('storage.set', { key: 'team.chat.rooms', value: JSON.parse(JSON.stringify(list)) }).catch((e) => orca.log('[rooms] publish bị từ chối: ' + ((e && (e.message || e.error || e)) || e)))
          }
        }
      }
      // Infinite scroll (task_a7745e794602): panel ghi pageReq {sig, channel, before}
      // → publish trang tin cũ vào pageRes (1 res/req — req cũ không lặp lại).
      try {
        const reqR = await orca.host.call('storage.get', { key: 'team.chat.pageReq' })
        const req = reqR && reqR.value
        if (req && req.sig && req.sig !== lastPageResSig) {
          lastPageResSig = req.sig
          const lines = await readOlderFromDb(String(req.channel || 'general'), Number(req.before) || 0, 200)
          await orca.host.call('storage.set', { key: 'team.chat.pageRes', value: { req: req.sig, lines } }).catch((e) => orca.log('[page] publish bị từ chối: ' + ((e && (e.message || e.error || e)) || e)))
        }
      } catch (e) { orca.log('[page] lỗi: ' + (e && e.message || e)) }
      // HOI-54 room search: panel ghi searchReq {sig, channel, query} → main
      // searchMessages (LIKE escape) → searchRes {sig, channel, rows} (1 res/req).
      try {
        const sReqR = await orca.host.call('storage.get', { key: 'team.chat.searchReq' })
        const sReq = sReqR && sReqR.value
        if (sReq && sReq.sig && sReq.sig !== lastSearchResSig) {
          lastSearchResSig = sReq.sig
          let res
          try {
            const rows = withTeamDb((db) => searchMessages(db, String(sReq.channel || 'general'), String(sReq.query || '')))
            res = { sig: sReq.sig, channel: sReq.channel, rows }
          } catch (e) {
            res = { sig: sReq.sig, channel: sReq.channel, error: (e && e.message) || String(e) }
          }
          await orca.host.call('storage.set', { key: 'team.chat.searchRes', value: res }).catch((e2) => orca.log('[search] publish bị từ chối: ' + ((e2 && (e2.message || e2.error || e2)) || e2)))
        }
      } catch (e) { orca.log('[search] lỗi: ' + (e && e.message || e)) }
      void publishTerminals()
      void publishProjects()
      void publishProviders()
      void publishWorkers()
      void publishMindmaps().catch(() => {})
      void watchWorkers().catch((e) => orca.log('[watchdog] lỗi tick: ' + ((e && e.message) || e)))
      // HOI-58 — dọn row ma captain (pane có ≥2 row live lệch key/room: giữ row
      // hired cũ nhất = room gốc, end còn lại). SQL 1 query — mỗi tick là rẻ.
      try { withTeamDb((db) => cleanupGhostCaptainRows(db)) }
      catch (e) { orca.log('[reg] cleanup row ma lỗi: ' + ((e && e.message) || e)) }
      // Spawn fail KHÔNG được giết tick (publish slots cùng tick phải vẫn chạy) —
      // captainSupervisor có try/catch trong; catch ngoài chỉ log thay vì nuốt câm.
      void captainSupervisor().catch((e) => orca.log('[captain-supervisor] lỗi tick: ' + ((e && e.message) || e)))
      // Captain status cho settings panel: theo TỪNG room (room = worktree + captain trực).
      // Room-set tự tính mỗi tick (registry + kênh trong tail) — không phụ thuộc
      // biến chỉ cập nhật khi tail đổi (bug settings 🔴 dù captain online).
      try {
        const entries = await captainEntries()
        const live = await livePanes()
        const roomsReg = await loadRooms()
        const roomSet = new Set(Object.keys(roomsReg).filter((r) => roomsReg[r].status !== 'deleted'))
        for (const line of tail) {
          try {
            const ch = JSON.parse(line).channel
            if (ch && !(roomsReg[ch] && roomsReg[ch].status === 'deleted')) roomSet.add(ch)
          } catch { /* skip */ }
        }
        const byRoom = {}
        for (const r of roomSet) {
          const hit = entries.find((c) => c.room === r && live.has(c.pane))
          byRoom[r] = hit ? { online: true, pane: hit.pane, worktree: hit.worktree } : { online: false }
        }
        const sig = JSON.stringify(byRoom)
        if (sig !== lastCaptainSig) { lastCaptainSig = sig; await orca.host.call('storage.set', { key: 'team.chat.captain', value: byRoom }).catch(() => {}) }
        void publishRoomInfo(roomSet).catch((e) => orca.log('[room-info] lỗi: ' + ((e && e.message) || e)))
        void publishAutonomyCatalog().catch((e) => orca.log('[autonomy-catalog] lỗi tick: ' + ((e && e.message) || e)))
        void publishRoomStatus(roomSet, roomsReg).catch((e) => orca.log('[room-status] lỗi: ' + ((e && e.message) || e)))
        // AUTONOMY poll (slice 2): roomSet có sẵn từ captain-status — poll tự
        // throttle 7' nên gọi mỗi tick là rẻ; lỗi đã bắt trong pollTick.
        // HOI-20 seam: đọc pollNow/stopAll (nút panel Mission Control) TRƯỚC khi
        // gọi — force đưa thẳng vào tick này, key đọc 1 lần rồi clear.
        const force = await consumeAutonomySignals()
        // SF-3 flip: poll chuyển builtin khi ORCA_TEAM_CHAT_BUILTIN=1.
        if (!builtinAutonomy) void autonomyPoll.pollTick(roomSet, { force }).catch((e) => orca.log('[autonomy] lỗi tick: ' + ((e && e.message) || e)))
        // HOI-21 mục 8: notify nhắc CEO cho ticket blocked/pr_open — tự throttle
        // bằng dedupe kv (notifyTick mỗi tick 2s là rẻ: 1 query/room enabled).
        void ticketNotifier.notifyTick(roomSet).catch((e) => orca.log('[autonomy-notify] lỗi tick: ' + ((e && e.message) || e)))
        // HOI-24 cụm 2a: retry tin 🎟 pending — throttle 60s in-memory.
        if (Date.now() - lastPendingRetryAt >= 60_000) {
          lastPendingRetryAt = Date.now()
          void retryPendingAnnounces().catch((e) => orca.log('[autonomy-announce] lỗi tick: ' + ((e && e.message) || e)))
        }
        // HOI-71 snooze — throttle 60s như pending retry; lỗi 1 vòng không giết tick.
        if (Date.now() - lastSnoozePushAt >= 60_000) {
          lastSnoozePushAt = Date.now()
          void pushDueSnoozes().catch((e) => orca.log('[snooze] lỗi tick: ' + ((e && e.message) || e)))
        }
        // Re-prompt seam (CEO duyệt 14/11): chỉ room autonomy enabled — lỗi 1
        // room không giết room khác. Tick 2s nhưng seam tự throttle kv 5'.
        void (async () => {
          for (const r of roomSet) {
            try {
              // HOI-43: briefing onboarding — throttle 30s/room in-memory, trigger
              // trong lib (worker mới hired hoặc tin "briefing"), kv DB chống post lặp.
              if (Date.now() - (lastBriefingCheckAt.get(r) || 0) >= 30_000) {
                lastBriefingCheckAt.set(r, Date.now())
                void briefingTick(r).catch((e) => orca.log('[briefing] lỗi room #' + r + ': ' + ((e && e.message) || e)))
              }
              const stAu = await readAutonomySettings(orca.host, r).catch(() => null)
              if (!stAu || stAu.enabled !== true) continue
              const out = await captainReprompt.checkTick(r)
              if (out.injected) orca.log('[reprompt] room #' + r + ' đã inject captain idle → ' + out.pane)
              // HOI-23 P1 watchdog observe-only — tự dedupe kv, tick 2s là rẻ.
              // HOI-30: rules (e)/(f) ACTION (DONE hộ + respawn) — acted đếm
              // hành động đã làm (từng tin đều post room minh bạch).
              // SF-3 flip: watchdog chuyển builtin — seamFresh.wake vẫn update
              // mỗi tick (health-ping kiểm loop plugin sống; health watchdog
              // builtin khai trade-off trong DONE).
              if (!builtinAutonomy) {
                const wd = await watchdog.checkTick(r)
                if (wd.warned) orca.log('[watchdog] room #' + r + ' đã post ' + wd.warned + ' tin ⚠️')
                if (wd.acted) orca.log('[watchdog] room #' + r + ' đã HÀNH ĐỘNG ' + wd.acted + ' lần (DONE hộ/respawn)')
              }
              seamFresh.wake = Date.now() // HOI-44: lớp wake sống — seam vừa chạy không throw
              // HOI-44 phần 1: health ping giờ — throttle 1h/room trong lib.
              const hp = await healthPing.healthTick(r)
              if (hp.action === 'pinged' && hp.failed.length) orca.log('[health-ping] room #' + r + ' lớp gãy: ' + hp.failed.join(', '))
              // HOI-54: mirror health vào storage cho panel Mission Control
              // (sig-guard như team.chat.captain — không ghi nếu không đổi).
              if (hp.action === 'pinged' && Array.isArray(hp.results)) {
                try {
                  const cur = await orca.host.call('storage.get', { key: 'team.chat.health' }).catch(() => null)
                  // storage.get bọc {value: data} — merge trên cur.value, không spread wrapper
                  const next = { ...((cur && cur.value) || {}), [r]: { at: Date.now(), results: hp.results } }
                  // sig CHỈ tính results (at đổi mỗi ping → sig luôn khác, guard vô nghĩa);
                  // set xong mới cập nhật sig — set fail thì tick sau retry.
                  const sig = JSON.stringify([r, hp.results])
                  if (sig !== lastHealthSig) {
                    await orca.host.call('storage.set', { key: 'team.chat.health', value: next })
                    lastHealthSig = sig
                  }
                } catch (e) { orca.log('[health-ping] mirror lỗi room #' + r + ': ' + ((e && e.message) || e)) }
              }
              // HOI-44 phần 2: soi cam kết 5'/room — throttle trong lib.
              await commitmentTracker.commitTick(r).catch((e) => orca.log('[commit] lỗi room #' + r + ': ' + ((e && e.message) || e)))
              // HOI-25 slice 1 headless cron loop — throttle 7'/room trong lib,
              // tick 2s gọi mỗi vòng là rẻ; lỗi 1 room không giết room khác.
              // SF-3 flip: cron + respawn chuyển builtin.
              if (!builtinAutonomy) {
                const cr = await autonomyCronLoop.cronTick(r)
                if (cr.action === 'spawn') orca.log('[autonomy-cron] room #' + r + ' spawn headless ticket ' + cr.ticket.identifier)
                // HOI-25 slice 2 pane persistence — guard cron-busy + 15'/room
                // trong lib; tick 2s gọi mỗi vòng là rẻ (alive-check trước hết).
                const rs = await captainRespawn.checkTick(r)
                if (rs.action === 'respawn') orca.log('[respawn] room #' + r + ' respawn captain (' + rs.mode + ') pane ' + rs.pane)
                else if (rs.action === 'error') orca.log('[respawn] room #' + r + ' tick lỗi: ' + rs.error)
              }
            } catch (e) { orca.log('[reprompt] lỗi room #' + r + ': ' + ((e && e.message) || e)) }
          }
        })().catch(() => {})
      } catch (e) { orca.log('[captain-status] lỗi: ' + (e && e.message || e)) }
      void mirrorRoster()
      // Router Captain: quét tin mới từ outside (owner/@captain) kể từ lần trước.
      for (const line of tail) {
        let m
        try { m = JSON.parse(line) } catch { continue }
        if (typeof m.at !== 'number' || m.at <= captainSeenAt) continue
        if (m.from === 'captain') {
          captainSeenAt = m.at
          if (!m.text.startsWith('📡')) { lastOwnerCommandAt = 0; stalledNotified = false }
          // HOI-44 phần 2: cam kết "sau N phút" → kv + đóng cam kết khớp nội dung.
          if (m.channel) {
            void commitmentTracker.observeCaptainMessage(m.channel, m.text)
              .catch((e) => orca.log('[commit] observe lỗi: ' + ((e && e.message) || e)))
          }
          continue
        }
        if (m.role === 'owner' || /@captain/i.test(String(m.text || ''))) {
          captainSeenAt = m.at
          // HOI-57 seam 2: tin owner/CEO = tin nguồn mới — đánh thức cron ngủ
          // (bump respawn kv; fail-soft — bump lỗi không chặn route tin).
          if (m.channel) {
            try { withTeamDb((db) => bumpCronRespawn(db, m.channel)) }
            catch (e) { orca.log('[autonomy-cron] bump respawn lỗi room #' + m.channel + ': ' + ((e && e.message) || e)) }
          }
          // HOI-26 kill switch — CEO nhắn đúng "dừng" → tắt autonomy room,
          // KHÔNG route xuống captain pane (lệnh hệ thống, không phải việc).
          if (isKillSwitchMessage(m.text) && m.channel) {
            try {
              const cur = await readAutonomySettings(orca.host, m.channel)
              await writeAutonomySettings(orca.host, m.channel, { ...cur, enabled: false })
              await appendLine({ from: 'system', role: 'system', channel: m.channel,
                text: '🛑 Kill switch: CEO nhắn "dừng" — autonomy room #' + m.channel + ' TẮT (enabled=false). Vòng cron kế tự dừng. Bật lại qua panel Mission Control.' }).catch(() => {})
              orca.log('[autonomy] kill switch room #' + m.channel)
            } catch (e) { orca.log('[autonomy] kill switch lỗi room #' + m.channel + ': ' + ((e && e.message) || e)) }
            lastOwnerCommandAt = m.at
            continue
          }
          await captainAck(m)
          await captainRoute(m)
          lastOwnerCommandAt = m.at
          stalledNotified = false
        }
      }
      // Watchman mini: lệnh Wakii > 10 phút không thấy captain trả lời thật → cảnh báo Wakii 1 lần.
      if (lastOwnerCommandAt && Date.now() - lastOwnerCommandAt > 10 * 60 * 1000 && !stalledNotified) {
        stalledNotified = true
        await orca.host.call('notifications.show', {
          title: 'Wakii Team — Captain im lặng >10 phút',
          body: 'Có lệnh Wakii chưa được Captain trả lời. Kiểm tra terminal Captain (có thể kẹt turn dài).'
        }).catch(() => {})
      }
    } catch { /* chat là best-effort — không chặn activate */ }
  }
  orca.log('wakii.team-chat activate: tick đầu…')
  setTeamDbLogger((m) => orca.log(m)) // init/read DB fail log ra plugin logs — hết swallow câm (blocker DONE 10/11)
  void tick().catch((e) => orca.log('wakii.team-chat tick đầu LỖI: ' + ((e && e.stack) || e)))
  const chatTimer = setInterval(() => {
    tick().catch((e) => orca.log('wakii.team-chat tick LỖI (bỏ qua, tick kế tiếp): ' + ((e && e.stack) || e)))
  }, 2000)

  orca.log('wakii.team-chat v1.0.0: chat bus sẵn sàng (SQLite DB-only)')
  return () => clearInterval(chatTimer)
}

// Brief Captain floating + 2 đường wake đã tách sang lib/wake.mjs (FI-98)
// — re-export giữ tương thích import của tests + kit-rehash-check.
export { floatingCaptainBrief, wakeRoomCaptain } from './lib/wake.mjs'

// Re-exports tương thích — tests + kit-rehash-check import qua main.mjs.
export { setKitGuardLogger, resetKitRepeatGuard, kitBinCatalog, computeKitHash, installedKitIntact, assertCapability, runKit } from './lib/kit-bins.mjs'
export { installKit } from './lib/kit-install.mjs'
export { buildStoryHookGroups, readKitHookManifests, mergeStoryHookSettings, mergeStoryHooks } from './lib/story-hooks.mjs'
export { parseWakiiMeta } from './lib/story-snapshot.mjs'
export { saveWakiiStory } from './lib/wakii-save.mjs'
