// HOI-25 Slice 2 — pane persistence (CEO + Wakii duyệt [PLAN] 14/11): captain
// pane chết → respawn GIỮ context qua `claude --resume <sessionId>`, fallback
// spawn mới brief hợp đồng (path team-captain-spawn). Module thuần DI (pattern
// watchdog.mjs) — main.mjs nối SQL kv + CLI seams;
// test mock hết, KHÔNG DB thật, KHÔNG process.
//
// Ghi chú duyệt (Captain 14/11): SKIP khi cron headless in-flight (kv
// team.chat.autonomy.cron.inflight.<room> còn hạn / spawn claims còn hạn) —
// tránh respawn pane captain + cron spawn headless trùng nhau = 2 captain
// cùng room.
//
// Nguồn session-id (điều tra 14/11, đáng tin): hook SessionStart orca inject
// vào MỌI pane có stdin JSON session_id + env ORCA_PANE_KEY (tabId:leafId).
// kit/lib/captain-session-reg.py ghi kv captain.session.pane.<paneKey>; tick
// này sync sang kv captain.session.<room> khi captain còn sống (pane chết mất
// paneKey → room-level là persistence đúng). Hợp lệ = transcript jsonl tồn
// tại (~/.claude/projects/<cwd encode '/'+'.'→'-'>/<sessionId>.jsonl).
//
// Guard respawn loop (spec mục 4): claim kv nguyên tử
// captain.respawn.claim.<room>.<bucket 15'> INSERT OR IGNORE — thua claim =
// đã respawn trong cửa sổ → ⚠️ room nhờ Wakii can thiệp (dedupe kv cùng
// bucket), KHÔNG respawn lần 2.
const RESPAWN_WINDOW_MS = 15 * 60_000

// Prefix match 2 chiều (parity captain-alive.py / supervisor handleMatch) —
// REG pane có thể dạng ngắn so handle full UUID. Rỗng không khớp gì.
export function paneMatches(pane, handle) {
  return (
    Boolean(pane) &&
    Boolean(handle) &&
    (pane === handle || handle.startsWith(pane) || pane.startsWith(handle))
  )
}

// Encode cwd → tên dir project claude (~/.claude/projects/<enc>):
// '/' và '.' → '-' (sample: /Users/x/y → -Users-x-y).
export function encodeCwdProject(cwd) {
  return String(cwd || '')
    .split('/')
    .map((s) => s.replaceAll('.', '-'))
    .join('-')
}

export function createCaptainRespawn({
  listCaptains, // async (room) => [{pane, worktree}] — workers name=captain ended_at IS NULL
  livePanes, // async () => Set|[] — pane query fail/rỗng → không ai live (fail-safe như watchdog)
  hasActiveTickets, // async (room) => boolean — tickets status IN ACTIVE_TICKET_STATES
  cronBusy, // async (room) => boolean — kv cron in-flight/spawn claims còn hạn (ghi chú duyệt)
  readRoomSession, // async (room) => {sessionId, cwd, at}|null — kv captain.session.<room>
  writeRoomSession, // async (room, sess) => void
  readPaneSession, // async (paneKey) => {sessionId, cwd, at}|null — kv captain.session.pane.<paneKey>
  paneIdentity, // async (handle) => paneKey|null — tabId:leafId từ terminal list
  sessionValid, // async (sessionId, cwd) => boolean — transcript jsonl tồn tại
  resolveWorktree, // async (room) => string — rooms.worktree (fallback captain cũ → checkout chính, caller lo)
  claimRespawn, // async (room, bucket) => boolean — INSERT OR IGNORE kv (nguyên tử, 2 host chỉ 1 thắng)
  claimEscalate, // async (room, bucket) => boolean — dedupe tin ⚠️ 1 lần/bucket
  endCaptainRows, // async (room, keepPane) => number — UPDATE ended_at các row captain room (trừ keepPane)
  putCaptainRow, // async (pane, room, worktree) => void — row mới name=captain
  spawnResume, // async (room, cwd, sessionId) => string — pane mới (handle) hoặc '' khi fail
  spawnFresh, // async (room, cwd) => string — fallback agent launch + brief (path cũ)
  warn, // async (room, text) => void — post ⚠️ vào room
  postRoom, // async (room, text) => void
  log = () => {},
  now = Date.now,
  respawnWindowMs = RESPAWN_WINDOW_MS
}) {
  const liveSet = async () => {
    let live = null
    try {
      live = await livePanes()
    } catch (e) {
      log(`livePanes lỗi: ${(e && e.message) || e}`)
    }
    return live && typeof live.has === 'function' ? live : new Set(live || [])
  }

  const alivePaneOf = async (room) => {
    const captains = await listCaptains(room)
    const live = await liveSet()
    for (const c of captains) {
      for (const h of live) {
        if (paneMatches(c.pane, h)) {
          return c
        }
      }
    }
    return null
  }

  const respawnWith = async (room, cwd, sessionId) => {
    const pane = sessionId ? await spawnResume(room, cwd, sessionId) : ''
    if (pane) {
      return { pane, mode: 'resume' }
    }
    const fresh = await spawnFresh(room, cwd)
    return fresh ? { pane: fresh, mode: 'fresh' } : null
  }

  const checkTick = async (room) => {
    const out = { action: 'noop' }
    try {
      const alive = await alivePaneOf(room)
      if (alive) {
        // Captain sống → sync session-id pane-level → room-level (heartbeat
        // seam spec mục 2). Pane identity/thiếu kv → giữ room kv cũ.
        try {
          const paneKey = await paneIdentity(alive.pane)
          const sess = paneKey ? await readPaneSession(paneKey) : null
          if (sess && sess.sessionId) {
            await writeRoomSession(room, { ...sess, pane: alive.pane, at: now() })
            out.syncedSession = sess.sessionId
          }
        } catch (e) {
          log(`room #${room} sync session lỗi: ${(e && e.message) || e}`)
        }
        out.action = 'alive'
        return out
      }

      // Chết mới xét respawn — chỉ khi room còn việc (spec mục 1).
      if (!(await hasActiveTickets(room))) {
        out.action = 'idle'
        return out
      }
      // Ghi chú duyệt: cron headless đang chạy = đã có "captain" khác lo room
      // — respawn pane sẽ tạo 2 captain cùng room → SKIP.
      if (await cronBusy(room)) {
        out.action = 'skip-cron'
        return out
      }

      // Guard 1 respawn/15'/room — claim nguyên tử; thua = đã respawn trong
      // cửa sổ mà captain vẫn chết → ⚠️ nhờ Wakii can thiệp (dedupe/bucket).
      const bucket = Math.floor(now() / respawnWindowMs)
      if (!(await claimRespawn(room, bucket))) {
        if (await claimEscalate(room, bucket)) {
          await warn(
            room,
            `⚠️ [RESPAWN-LOOP] captain #${room} chết lại trong 15 phút sau respawn — nhờ Wakii can thiệp (không respawn lần 2)`
          )
          out.warned = true
        }
        out.action = 'throttled'
        return out
      }

      const sess = await readRoomSession(room)
      const wt = (alive && alive.worktree) || (await resolveWorktree(room))
      const canResume = Boolean(
        sess && sess.sessionId && sess.cwd && (await sessionValid(sess.sessionId, sess.cwd))
      )
      const cwd = (sess && sess.cwd) || wt || ''
      const r = await respawnWith(room, cwd, canResume ? sess.sessionId : '')
      if (!r) {
        await warn(
          room,
          `⚠️ [RESPAWN-FAIL] captain #${room} respawn fail (không tạo được pane) — nhờ Wakii can thiệp`
        )
        out.action = 'fail'
        return out
      }
      // Registry hygiene chỉ cho pane handle thật — fresh path qua bin
      // team-captain-spawn/floating tự pop-match + register (không đụng).
      if (typeof r.pane === 'string' && r.pane.startsWith('term_')) {
        await endCaptainRows(room, r.pane)
        await putCaptainRow(r.pane, room, wt)
      }
      await postRoom(
        room,
        `🔄 Captain respawn (${
          r.mode === 'resume'
            ? `claude --resume ${String(sess.sessionId).slice(0, 8)}… — giữ context`
            : 'spawn mới brief hợp đồng — session cũ không hợp lệ/không có'
        }) pane ${r.pane}`
      )
      out.action = 'respawn'
      out.mode = r.mode
      out.pane = r.pane
      return out
    } catch (e) {
      out.action = 'error'
      out.error = (e && e.message) || String(e)
      log(`room #${room} respawn tick lỗi: ${out.error}`)
    }
    return out
  }

  return { checkTick }
}
