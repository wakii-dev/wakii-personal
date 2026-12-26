// HOI-23 P1 — watchdog observe-only trong plugin (CEO duyệt [PLAN] 14/11).
// Runner ĐỌC DB/panes + post tin ⚠️ vào room — KHÔNG dispatch, KHÔNG move
// ticket, KHÔNG respawn (phase 2 mới mutation). Pattern DI thuần như
// captain-reprompt.mjs / autonomy-notify.mjs — main.mjs wire host.
// Rules:
//  (a) worker live + không tin trong room >30' → IDLE-WARN, >45' → STUCK;
//      1 tin/ticket/giai đoạn dedupe kv claim (INSERT OR IGNORE — 2 host cùng
//      DB chỉ 1 host post); baseline = tin cuối của worker (fallback hiredAt)
//      → worker có tin mới = mốc reset tự nhiên (baseline mới → key claim mới).
//  (b) ticket building + room không activity (mọi sender) >30' → ⚠️ nhắc
//      captain checklist (defect A1); dedupe kv/ticket theo baseline room.
//  (c) preflight Linear tick đầu PHIÊN (sessionId = lúc module tạo — app
//      restart = phiên mới): fail/throw → ⚠️ đúng 1 lần (claim kv + latch).
//  (d) HOI-25 slice 3 — ticket building/review updated_at đứng quá stallMs
//      (default 45', configurable settings) → ⚠️ 1 lần/stall, kv claim theo
//      ticketId:updatedAt — ticket tiến triển (updated_at đổi) = stall mới =
//      được nhắc lại. Message kèm heuristic "đang chờ gì": dispatch rỗng →
//      chờ captain nhận; prUrl rỗng → chờ PR; còn lại → chờ deploy/review.
// HOI-30 — phase 2 ACTION (evidence-only, mọi hành động post room minh bạch,
// guard kv chống lặp; seams không wire (host cũ) → rules tự tắt, observe-only):
//  (e) DONE-HỘ: ticket building có dispatch + orchestration row state=
//      'succeeded' (process exit sạch = evidence xong việc — kịch bản 14/11:
//      weaver xong nhưng DONE post fail) + worker im trong room ≥ doneQuietMs
//      (vừa nhắn = captain còn đang xử, không đoán hộ) → post ✅ [DONE-HỘ] +
//      actDone chuyển building→review. Kv claim theo ticketId:updatedAt.
//  (f) WORKER-RESPAWN: orchestration row state='running' (việc chưa xong) +
//      liveness='exited'/attention interruption (pane chết thật) → respawn
//      worker bằng worker-start --retry-of (kịch bản duyệt sẵn — spec giữ
//      nguyên). Kv claim bucket 15'/ticket như captain-respawn slice 2; fail →
//      ⚠️ 1 lần/bucket nhờ captain, KHÔNG retry (fence không thử cách 2).
// Fail-safe (ghi chú Captain): livePanes query fail/trả rỗng → coi KHÔNG live
// — im, không ⚠️ oan. Format tin: '⚠️ [STUCK|IDLE-WARN] <worker> <ticket> im <N> phút'.
const MIN = 60_000

// HOI-23 hoàn thiện (pilot finding #1 18:30): seam listWorkers merge 2 nguồn —
// workers table (chỉ có captain; worker team-orch không ghi bảng này) +
// orchestration worker-list. Shape JSON thật 14/11: {dispatchId, taskId, state,
// liveness, agent, terminal, terminalState, workspace, host} — KHÔNG name,
// KHÔNG hired_at → name fallback agent, hiredAt undefined. Row có
// name/display-name (host mới) ưu tiên. Dedupe theo pane — DB row thắng (name
// thật từ registry). Row không terminal bỏ (không pane thì không kiểm live).
export function mergeOrchestrationWorkers(dbWorkers, orchWorkers) {
  const byPane = new Map()
  for (const w of dbWorkers || []) {
    if (w && w.pane) {
      byPane.set(w.pane, w)
    }
  }
  for (const o of orchWorkers || []) {
    if (!o || !o.terminal) {
      continue
    }
    if (byPane.has(o.terminal)) {
      continue
    }
    byPane.set(o.terminal, {
      pane: o.terminal,
      name: o.name || o['display-name'] || o.agent || '',
      dispatch: o.dispatchId || o.dispatch || '',
      hiredAt: o.hiredAt ?? o.hired_at
    })
  }
  return [...byPane.values()]
}

export function createWatchdog({
  listWorkers, // async (room) => [{pane, name, dispatch, hiredAt}] — ended_at IS NULL
  livePanes, // async () => Set|[] — pane query fail/rỗng → không ai live
  lastMessageAt, // async (room, sender|null, opts) => ms|0 — null = mọi sender; opts.since = chỉ tin SAU mốc
  listBuildingTickets, // async (room) => [{identifier}] — status='building'
  listStallTickets = async () => [], // async (room) => [{id, identifier, status, dispatch, prUrl, updatedAt}] — building/review
  listDispatchTickets, // async (room) => [{dispatch, identifier}]
  warn, // async (room, text) => void — post ⚠️ vào room
  wake = null, // async (room) => any — inject prompt captain; null = chỉ post (TASK C CEO 15/11)
  kvClaim, // async (key, value) => boolean — true = claim mới (INSERT OR IGNORE)
  kvGet = null, // async (key) => string|null — đọc kv (HOI-55 slice C streak); null = in-memory
  kvSet = null, // async (key, value) => void — ghi kv; null = in-memory
  preflightLinear, // async () => boolean — `orca linear list --limit 1` ok?
  now = Date.now,
  warnMs = 30 * MIN,
  stuckMs = 45 * MIN,
  stallMs = 45 * MIN, // rule (d) — ngưỡng đứng của ticket; stallMsFor (settings) đè per room
  stallMsFor, // async (room) => ms|0 — đọc settings per tick; 0/null → dùng stallMs
  orchWorkers = async () => [], // async (room) => [{dispatchId, state, liveness, attention, name, agent}] — orchestration worker-list
  actDone = null, // async (room, text, ticket) => void — post DONE-hộ + UPDATE building→review; null = rule (e) tắt
  respawnWorker = null, // async (room, ticket, orchRow) => {ok, detail}; null = rule (f) tắt
  doneQuietMs = 5 * MIN, // HOI-30 DoD: worker im ≥5' + state succeeded mới DONE hộ
  respawnWindowMs = 15 * 60_000, // bucket chống respawn lặp (như captain-respawn)
  preflightEveryMs = 5 * MIN, // HOI-55 slice C — nhịp preflight lại credential
  log = () => {}
}) {
  // Phiên = life của module instance (activate → app restart = phiên mới).
  const sessionId = `s${now()}`
  let preflightDone = false
  let lastPreflightAt = 0
  let memStreak = 0 // fallback khi kvGet/kvSet chưa wire (host cũ)
  let credEpoch = 0 // đếm lần hồi phục sau fail — re-arm card cho lần chết KẾ (review P2-3)
  const readStreak = async () => {
    if (!kvGet) {
      return memStreak
    }
    try {
      const n = Number(await kvGet('autonomy.linear.failStreak'))
      return Number.isFinite(n) ? n : 0
    } catch {
      return memStreak
    }
  }
  const writeStreak = async (n) => {
    memStreak = n
    if (!kvSet) {
      return
    }
    try {
      await kvSet('autonomy.linear.failStreak', String(n))
    } catch {
      /* kv lỗi → in-memory vẫn chạy */
    }
  }
  const fmtIdle = (idle) => Math.round(idle / MIN)
  // TASK C — warn 2 mức (CEO duyệt plan A/B/C 15/11): class stall/blocker
  // (STUCK ~ pane chết, PREFLIGHT, CHECKLIST-A1, TICKET-STALL, RESPAWN-FAIL)
  // post room + wake(room) — captain pane idle không thấy ⚠️ (Sự cố: watchdog
  // post TICKET-STALL nhưng captain không biết, CEO phải báo tay). Class thường
  // (IDLE-WARN, RESPAWN thành công) giữ chỉ post. Wake fail KHÔNG nuốt warn.
  const WAKE_PHASES = new Set([
    'STUCK',
    'PREFLIGHT',
    'CHECKLIST-A1',
    'TICKET-STALL',
    'RESPAWN-FAIL'
  ])
  const warnAndWake = async (room, text, phase) => {
    await warn(room, text)
    if (!wake || !WAKE_PHASES.has(phase)) {
      return
    }
    let r = null
    try {
      r = await wake(room)
    } catch (e) {
      log(`room #${room} wake ${phase} lỗi: ${(e && e.message) || e}`)
      return
    }
    // Delivery confirm mức log: wake seam (wakeCaptainFor) có delivery riêng
    // (spawn/re-prompt) — null/trống = không deliver → tick kế seam retry.
    log(`room #${room} wake ${phase}${r ? ' 📨 delivered' : ' 🔁 không deliver — tick kế'}`)
  }

  const checkTick = async (room) => {
    const out = { warned: 0, acted: 0 }
    try {
      // Rule (c) — HOI-55 slice C: preflight throttle 5'/tick (trước: 1 lần/
      // phiên — credential chết báo 1 lần rồi poll retry lỗi mãi). Streak fail
      // liên tiếp kv 'autonomy.linear.failStreak': ≥3 → đúng 1 card chỉ dẫn
      // reconnect (poll skip ở fetchIssues main.mjs đọc cùng key); OK bất kỳ
      // lúc nào → reset 0. Claim kv chống 2 host như cũ.
      if (!preflightDone || now() - lastPreflightAt >= preflightEveryMs) {
        preflightDone = true
        lastPreflightAt = now()
        let ok = false
        try {
          ok = await preflightLinear()
        } catch (e) {
          log(`room #${room} preflight lỗi: ${(e && e.message) || e}`)
        }
        const streak = await readStreak()
        if (ok) {
          if (streak !== 0) {
            if (streak > 0) {
              credEpoch++
            }
            await writeStreak(0)
          }
        } else {
          const s2 = streak + 1
          await writeStreak(s2)
          if (s2 >= 3) {
            // Card 1 lần/EPISODE (mỗi lần chết kể từ lần hồi phục kế) — kvClaim
            // chống lặp trong episode; credEpoch tăng khi OK-sau-fail (re-arm).
            const cardKey = `autonomy.linear.credcard.${sessionId}.${credEpoch}`
            if (await kvClaim(cardKey, now())) {
              await warnAndWake(
                room,
                `⚠️ [LINEAR-CRED] Linear credential hỏng ${s2} tick liên tiếp — poll TẠM DỪNG (không retry lỗi nữa). Wakii/CEO: Settings → Linear → Reconnect; preflight tự retry ≤5' và tự bỏ dừng khi OK.`,
                'PREFLIGHT'
              )
              out.warned++
            }
          } else if (s2 === 1) {
            const key = `autonomy.watchdog.preflight.${sessionId}`
            if (await kvClaim(key, now())) {
              await warnAndWake(
                room,
                '⚠️ [PREFLIGHT] Linear không phản hồi tick đầu phiên — kiểm token/rate limit (báo 1 lần)',
                'PREFLIGHT'
              )
              out.warned++
            }
          }
        }
      }

      // Rule (a) — worker live im quá lâu. livePanes fail/rỗng → im (fail-safe).
      let live = null
      try {
        live = await livePanes()
      } catch (e) {
        log(`room #${room} livePanes lỗi: ${(e && e.message) || e}`)
      }
      const liveSet = live && typeof live.has === 'function' ? live : new Set(live || [])
      let workers = null
      if (liveSet.size > 0) {
        workers = await listWorkers(room)
        // Rule (g) — HOI-57 seam 3 lane detection: ≥2 captain live cùng room =
        // 2 lane tranh đua → ⚠️ 1 lần/24h/cặp (kv-claim theo cặp pane). TTL 24h
        // theo hired_at: captain hire cũ hơn 24h = row REG stale, bỏ qua (không
        // oan). hired_at thiếu (nguồn orchestration fallback) → pane live thật,
        // vẫn tính. Warn class thường — chỉ post, KHÔNG wake.
        const captainsLive = (workers || []).filter(
          (w) =>
            w &&
            w.name === 'captain' &&
            liveSet.has(w.pane) &&
            !(Number.isFinite(Number(w.hiredAt)) && now() - Number(w.hiredAt) >= 24 * 60 * MIN)
        )
        for (let i = 0; i < captainsLive.length; i++) {
          for (let j = i + 1; j < captainsLive.length; j++) {
            const a = captainsLive[i]
            const b = captainsLive[j]
            const pair = [String(a.pane), String(b.pane)].sort().join('.')
            // P1 review: mốc hire mới nhất của cặp vào key — captain respawn
            // CÙNG pane (upsert hired_at mới) tạo key mới → race tái diễn vẫn
            // warn lại được (claim per cặp-pane vĩnh viễn = mù với respawn).
            const hireMark = Math.max(Number(a.hiredAt) || 0, Number(b.hiredAt) || 0)
            const key = `autonomy.watchdog.${room}.lanecaptain.${pair}.${hireMark}`
            if (!(await kvClaim(key, now()))) {
              continue
            }
            await warn(
              room,
              `⚠️ lane captain khác đang trực (${a.name} @ ${a.pane} + ${b.name} @ ${b.pane}) — xác nhận absorb hay nhượng quyền`
            )
            out.warned++
            log(`room #${room} watchdog LANE-CAPTAIN ${a.pane} + ${b.pane}`)
          }
        }
        const tickets = await listDispatchTickets(room)
        const ticketOf = new Map(tickets.map((t) => [t.dispatch, t.identifier]))
        for (const w of workers) {
          if (!w || !liveSet.has(w.pane)) {
            continue
          }
          // HOI-55 slice A: base theo PHIÊN — only tin SAU hired_at (tin phiên
          // cũ luôn mới hơn hired_at phiên mới → FP STUCK 19:27). Không có tin
          // sau hired_at → base = hiredAt.
          const base = (await lastMessageAt(room, w.name, { since: w.hiredAt })) || w.hiredAt || 0
          if (!base) {
            continue
          }
          const idle = now() - base
          if (idle <= warnMs) {
            continue
          }
          const phase = idle > stuckMs ? 'STUCK' : 'IDLE-WARN'
          // Baseline trong key: worker có tin mới → base đổi → key mới claim được (reset).
          const key = `autonomy.watchdog.${room}.worker.${w.name}.${phase}.${base}`
          if (!(await kvClaim(key, idle))) {
            continue
          }
          const ticket = ticketOf.get(w.dispatch) || '-'
          await warnAndWake(
            room,
            `⚠️ [${phase}] ${w.name} ${ticket} im ${fmtIdle(idle)} phút`,
            phase
          )
          out.warned++
          log(`room #${room} watchdog ${phase} worker ${w.name} im ${fmtIdle(idle)}'`)
        }
      }

      // Rule (b) — ticket building + room im hoàn toàn >30' (defect A1).
      const roomLast = (await lastMessageAt(room, null)) || 0
      if (roomLast) {
        const idle = now() - roomLast
        if (idle > warnMs) {
          const building = await listBuildingTickets(room)
          if (building.length) {
            const ids = building.map((t) => t.identifier).join(', ')
            const key = `autonomy.watchdog.${room}.roomidle.${roomLast}`
            if (await kvClaim(key, idle)) {
              await warnAndWake(
                room,
                `⚠️ [CHECKLIST-A1] room im ${fmtIdle(idle)} phút — ticket ${ids} building, captain chạy checklist`,
                'CHECKLIST-A1'
              )
              out.warned++
              log(`room #${room} watchdog CHECKLIST-A1 room im ${fmtIdle(idle)}'`)
            }
          }
        }
      }

      // Rule (d) — HOI-25 slice 3: đo tiến độ theo TICKET (không chỉ theo im-
      // lặng worker — ticket kẹt 144' hôm nay phát hiện muộn). stallMsFor
      // trả 0/non-finite → dùng stallMs default. Observe-only như a/b/c.
      const limit = stallMsFor ? await stallMsFor(room) : stallMs
      const limitMs = Number.isFinite(limit) && limit > 0 ? limit : stallMs
      const stalled = await listStallTickets(room)
      for (const t of stalled) {
        if (!t || !t.updatedAt) {
          continue
        }
        const idle = now() - t.updatedAt
        if (idle <= limitMs) {
          continue
        }
        const waiting = !t.dispatch
          ? 'captain nhận (dispatch rỗng)'
          : !t.prUrl
            ? 'PR (pr_url rỗng)'
            : 'deploy/review'
        // Key theo updated_at: ticket đổi state/được đụng → nhắc lại được.
        const key = `autonomy.watchdog.${room}.ticketstall.${t.id}.${t.updatedAt}`
        if (!(await kvClaim(key, idle))) {
          continue
        }
        await warnAndWake(
          room,
          `⚠️ [TICKET-STALL] ${t.identifier} (${t.status}) đứng ${fmtIdle(idle)} phút — đang chờ: ${waiting}`,
          'TICKET-STALL'
        )
        out.warned++
        log(`room #${room} watchdog TICKET-STALL ${t.identifier} đứng ${fmtIdle(idle)}'`)
      }

      // Rules (e)/(f) — HOI-30 ACTION: chỉ đắt 1 lần worker-list/tick khi có
      // ticket actionable (có dispatch + seam đã wire); host cũ không wire → skip.
      const actionable = actDone || respawnWorker ? stalled.filter((t) => t && t.dispatch) : []
      if (actionable.length) {
        let orch = []
        try {
          orch = await orchWorkers(room)
        } catch (e) {
          log(`room #${room} orchWorkers lỗi: ${(e && e.message) || e}`)
        }
        const byDispatch = new Map(
          orch.filter((w) => w && w.dispatchId).map((w) => [w.dispatchId, w])
        )
        for (const t of actionable) {
          const w = byDispatch.get(t.dispatch)
          if (!w) {
            continue
          }
          const label = w.name || w.agent || t.dispatch
          // Rule (e) — DONE hộ: worker exit sạch + im ≥ doneQuietMs.
          if (actDone && t.status === 'building' && w.state === 'succeeded') {
            const lastMsg = (await lastMessageAt(room, label)) || 0
            if (!lastMsg || now() - lastMsg >= doneQuietMs) {
              // Key theo updated_at: captain revert review→building (đụng
              // ticket) mới cho DONE hộ lại — không ping-pong trên cùng state.
              const key = `autonomy.watchdog.${room}.doneho.${t.id}.${t.updatedAt}`
              if (await kvClaim(key, now())) {
                await actDone(
                  room,
                  `✅ [DONE-HỘ] ${t.identifier} — worker ${label} orchestration state=succeeded (exit sạch) nhưng chưa báo DONE ≥${Math.round(doneQuietMs / MIN)} phút — watchdog verify evidence, chuyển ticket building→review. Captain vào review sản phẩm.`,
                  t
                )
                out.acted++
                log(`room #${room} watchdog DONE-HỘ ${t.identifier} (worker ${label})`)
              }
            }
          }
          // Rule (f) — respawn worker pane chết giữa việc (state running).
          if (respawnWorker && w.state === 'running') {
            const dead =
              w.liveness === 'exited' ||
              (Array.isArray(w.attention) && w.attention.includes('interruption'))
            if (dead) {
              const bucket = Math.floor(now() / respawnWindowMs)
              const key = `autonomy.watchdog.${room}.wrespawn.${t.id}.${bucket}`
              if (await kvClaim(key, bucket)) {
                let r = null
                try {
                  r = await respawnWorker(room, t, w)
                } catch (e) {
                  r = { ok: false, detail: (e && e.message) || String(e) }
                }
                if (r && r.ok) {
                  await warn(
                    room,
                    `🔄 [RESPAWN] ${t.identifier} — worker pane chết giữa việc (state=running, liveness=${w.liveness || 'n/a'}) — auto respawn --retry-of ${t.dispatch}${r.detail ? ' → ' + `${r.detail}` : ''}`
                  )
                  out.acted++
                  log(`room #${room} watchdog RESPAWN ${t.identifier}`)
                } else {
                  await warnAndWake(
                    room,
                    `⚠️ [RESPAWN-FAIL] ${t.identifier} — auto respawn không xong (${(r && r.detail) || 'lý do không rõ'}) — nhờ captain xử lý (không retry trong bucket 15')`,
                    'RESPAWN-FAIL'
                  )
                  out.warned++
                  log(
                    `room #${room} watchdog RESPAWN-FAIL ${t.identifier}: ${(r && r.detail) || '?'}`
                  )
                }
              }
            }
          }
        }
      }
    } catch (e) {
      log(`room #${room} watchdog lỗi tick: ${(e && e.message) || e}`)
    }
    return out
  }
  return { checkTick }
}
