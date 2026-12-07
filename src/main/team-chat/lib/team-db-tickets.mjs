// team-chat tickets — state machine + CRUD (spec mục 3). Tách khỏi
// team-db.mjs (max-lines 600 cho .mjs); team-db.mjs re-export giữ compat.
// Move-only: khởi từ commit cutover DB-only (CEO 10/11).
import { ticketNotifKey } from './autonomy-notify.mjs'

// ── State machine tickets (spec mục 3) — pure, không đụng DB ──
// queued → planning → building → review → pr_open → done; bất kỳ non-terminal
// → blocked. Self-loop building→building = retry (mỗi lần vào building +1
// attempt, cap 2 — attempt 2 fail → blocked qua captain/poll, không retry nữa).
// HOI-45 recycle bin: bất kỳ non-terminal → canceled (lệnh `cancel` của CEO,
// kèm lý do); canceled → queued là đường reopen DUY NHẤT từ terminal.
export const TICKET_STATES = [
  'queued',
  'planning',
  'building',
  'review',
  'pr_open',
  'done',
  'blocked',
  'canceled'
]
export const TERMINAL_STATES = ['done', 'blocked', 'canceled']
const FORWARD_EDGES = new Set([
  'queued>planning',
  'planning>building',
  'building>review',
  'review>pr_open',
  'pr_open>done'
])

export function canTransition(from, to, extra = {}) {
  if (!TICKET_STATES.includes(from) || !TICKET_STATES.includes(to)) {
    return false
  }
  if (from === 'canceled') {
    return to === 'queued'
  } // reopen — đường thoát terminal duy nhất
  if (TERMINAL_STATES.includes(from)) {
    // HOI-57 seam 1: blocked → done duy nhất khi chứng cứ PR merged
    // (extra.dod.prMerged — pollPrStates nhánh blocked+merged truyền tự động).
    return from === 'blocked' && to === 'done' && !!(extra.dod && extra.dod.prMerged)
  }
  if (to === 'blocked' || to === 'canceled') {
    return true
  }
  if (from === 'building' && to === 'building') {
    return true
  } // retry, đếm attempt
  return FORWARD_EDGES.has(`${from}>${to}`)
}

const ATTEMPTS_CAP = 2

function rowToTicket(r) {
  return {
    id: r.id,
    room: r.room,
    provider: r.provider,
    issueId: r.issue_id,
    identifier: r.identifier,
    title: r.title,
    status: r.status,
    dispatchId: r.dispatch_id,
    worktree: r.worktree,
    prUrl: r.pr_url,
    prState: r.pr_state,
    issueUrl: r.issue_url || '',
    priority: r.priority ?? null,
    attempts: r.attempts,
    lastError: r.last_error,
    cancelReason: r.cancel_reason ?? null,
    archivedAt: r.archived_at ?? 0,
    dependsOn: r.depends_on ?? '',
    notified: r.notified,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

// HOI-53 mục 2 — rank thuần cho thứ tự nhặt queue: urgent (1) trước, high (2)
// sau, phần còn lại (0/3/4/null = none/medium/low/thiếu) chung một bậc. Tie
// cùng bậc → caller ORDER BY created_at ASC (ticket cũ trước).
export function ticketPriorityRank(priority) {
  if (priority === 1) {
    return 0
  }
  if (priority === 2) {
    return 1
  }
  return 2
}

// SQL ORDER fragment dùng chung (mục 2 AC: cột priority vào query ORDER) —
// CASE khớp ticketPriorityRank; caller nhét vào ORDER BY của query queue.
const PRIORITY_ORDER_SQL = 'CASE WHEN priority = 1 THEN 0 WHEN priority = 2 THEN 1 ELSE 2 END'

// INSERT OR IGNORE — trùng (provider, issue_id) trả null (dedupe cấp DB, S2).
export function insertTicket(db, t) {
  const id = t.id || crypto.randomUUID()
  const now = Date.now()
  const res = db
    .prepare(`INSERT OR IGNORE INTO tickets
    (id, room, provider, issue_id, identifier, title, status, dispatch_id, worktree, issue_url, priority, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?)`)
    .run(
      id,
      t.room,
      t.provider || 'linear',
      t.issueId,
      t.identifier,
      t.title || '',
      t.dispatchId ?? null,
      t.worktree ?? null,
      t.issueUrl ?? null,
      t.priority ?? null,
      t.createdAt ?? now,
      now
    )
  if (res.changes === 0) {
    return null
  }
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(id))
}

export function getTicket(db, id) {
  const r = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  return r ? rowToTicket(r) : null
}

// Ticket chưa terminal — nguồn đếm cho check maxConcurrent (spec mục 3).
// HOI-55 slice D: default views lọc archived (archived_at = 0).
export function listActiveTickets(db, room) {
  return db
    .prepare(`SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status IN
    ('queued','planning','building','review') ORDER BY created_at`)
    .all(room)
    .map(rowToTicket)
}

// Queued CHƯA có người nhận (dispatch_id rỗng) — nguồn re-wake captain
// (ruling CEO 14/11): room đầy vẫn phải nhắc captain nhặt backlog.
// Mở rộng building stale (CEO 14/11): ticket building mà dispatch KHÔNG có
// trong registry live của instance (opts.activeDispatchIds — dispatch Production
// ôm chéo về instance này không ai làm) HOẶC, khi không có registry (null),
// updated_at quá opts.staleMs (fallback 15') → cũng vào list re-wake.
export function listQueuedUnclaimedTickets(db, room, opts = {}) {
  const staleMs = opts.staleMs ?? 15 * 60_000
  const reg = Array.isArray(opts.activeDispatchIds) ? opts.activeDispatchIds : null
  let staleSql
  const args = [room]
  if (reg) {
    if (reg.length === 0) {
      staleSql = `status = 'building'` // registry rỗng → không dispatch nào đang làm
    } else {
      staleSql = `status = 'building' AND (dispatch_id IS NULL OR dispatch_id NOT IN (${reg.map(() => '?').join(',')}))`
      args.push(...reg)
    }
  } else {
    staleSql = `status = 'building' AND updated_at < ?`
    args.push((opts.nowMs ?? Date.now()) - staleMs)
  }
  return db
    .prepare(`SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND (
      (status = 'queued' AND dispatch_id IS NULL) OR (${staleSql})
    ) ORDER BY ${PRIORITY_ORDER_SQL}, created_at`)
    .all(...args)
    .map(rowToTicket)
}

// Guard chống lặp re-wake building stale: claim kv nguyên tử 1 lần/BATCH —
// key gồm room + id:updated_at từng ticket; ticket đổi state (updated_at đổi)
// → signature đổi → được wake lại. Multi-host an toàn như claimRoomPolicyPosted.
export function claimRewakeBatch(db, room, tickets) {
  const sig = tickets
    .map((t) => `${t.id}:${t.updatedAt}`)
    .sort()
    .join('|')
  const res = db
    .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(`team.chat.autonomy.rewake.${room}.${sig}`, '1', Date.now())
  return res.changes > 0
}

// Claim đăng tin 🎟 1 lần/ticket — nguyên tử ở cấp SQL: nhiều host cùng mở DB
// chỉ 1 host thắng (changes > 0), các host còn lại skip. Sống qua restart.
export function claimTicketNotified(db, id) {
  const res = db
    .prepare('UPDATE tickets SET notified = 1, updated_at = ? WHERE id = ? AND notified = 0')
    .run(Date.now(), id)
  return res.changes > 0
}

// Claim atomic ticket (task A, CEO 15/11): worker cướp ticket queued → planning
// — nguyên tử cấp SQL theo identifier: 2 claim liên tiếp chỉ 1 thắng
// (changes > 0), thua KHÔNG phải lỗi (ticket đã người nhận hoặc hết queued).
export function claimTicketAtomic(db, identifier) {
  const res = db
    .prepare(`UPDATE tickets SET status = 'planning',
    updated_at = strftime('%s','now') * 1000 WHERE identifier = ? AND status = 'queued'`)
    .run(identifier)
  return res.changes > 0
}

// Claim đăng POLICY autonomy 1 lần/room — kv key bền vững (restart + multi-host
// an toàn như claimTicketNotified).
export function claimRoomPolicyPosted(db, room) {
  const res = db
    .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(`team.chat.autonomy.policy_posted.${room}`, '1', Date.now())
  return res.changes > 0
}

// HOI-57 seam 2 — counter respawn của cron ngủ: key CỐ Ý có thêm segment
// ('.cron.respawn.' + room) nên KHÔNG khớp pattern xoá
// 'team.chat.autonomy.cron.<room>.%' của clearCronState — sống qua disband,
// cron chỉ thức lại khi bump mới hơn mốc sleep.
const CRON_RESPAWN_PREFIX = 'team.chat.autonomy.cron.respawn.'

export function bumpCronRespawn(db, room) {
  db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
    CRON_RESPAWN_PREFIX + room,
    String(Date.now()),
    Date.now()
  )
}

export function readCronRespawnAt(db, room) {
  const r = db.prepare('SELECT updated_at FROM kv WHERE key = ?').get(CRON_RESPAWN_PREFIX + room)
  return r ? r.updated_at : 0
}

// HOI-21 mục 8: claim notification hệ thống 1 lần/ticket/state (blocked, pr_open)
// — kv key qua ticketNotifKey (lib/autonomy-notify.mjs), nguyên tử như policy claim.
export function claimTicketStateNotified(db, ticketId, state) {
  const res = db
    .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(ticketNotifKey(ticketId, state), '1', Date.now())
  return res.changes > 0
}

// HOI-24 cụm 2a: pending announce — tin 🎟 claim thắng nhưng appendLine fail →
// lưu kv để tick kế retry CHỈ phần append (claim không chạy lại, không double-post).
const PENDING_ANNOUNCE_PREFIX = 'autonomy.pending_announce.'

export function savePendingAnnounce(db, ticketId, room, text) {
  db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
    PENDING_ANNOUNCE_PREFIX + ticketId,
    JSON.stringify({ room, text }),
    Date.now()
  )
}

export function listPendingAnnounces(db) {
  return db
    .prepare('SELECT key, value FROM kv WHERE key LIKE ? ORDER BY updated_at')
    .all(`${PENDING_ANNOUNCE_PREFIX}%`)
    .map((r) => {
      const { room, text } = JSON.parse(r.value)
      return { ticketId: r.key.slice(PENDING_ANNOUNCE_PREFIX.length), room, text }
    })
}

export function clearPendingAnnounce(db, ticketId) {
  db.prepare('DELETE FROM kv WHERE key = ?').run(PENDING_ANNOUNCE_PREFIX + ticketId)
}

// HOI-21 mục 8: tickets đang ở các state cần nhắc CEO (blocked, pr_open) — 1 room.
export function listTicketsByStates(db, room, states) {
  const placeholders = states.map(() => '?').join(',')
  return db
    .prepare(
      `SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status IN (${placeholders}) ORDER BY updated_at`
    )
    .all(room, ...states)
    .map(rowToTicket)
}

// HOI-55 slice D — archive + lịch sử: done ticket cũ hơn olderThanMs (default
// 24h) → archived_at = now (KHÔNG xoá dữ liệu). Trả số row archive.
export function archiveDoneTickets(
  db,
  room,
  { olderThanMs = 24 * 60 * 60_000, nowMs = Date.now() } = {}
) {
  const res = db
    .prepare(`UPDATE tickets SET archived_at = ?
    WHERE room = ? AND status = 'done' AND archived_at = 0 AND updated_at < ?`)
    .run(nowMs, room, nowMs - olderThanMs)
  return res.changes
}

// Lịch sử ticket: default chỉ row chưa archived; opts.archived = true → cả
// archived (lệnh xem lịch sử --archived). Cũ nhất trước.
export function listTicketsHistory(db, room, { archived = false } = {}) {
  const filter = archived ? '' : ' AND archived_at = 0'
  return db
    .prepare(`SELECT * FROM tickets WHERE room = ?${filter} ORDER BY created_at`)
    .all(room)
    .map(rowToTicket)
}

// HÀM DUY NHẤT chuyển state — kiểm rule bảng mục 3, fail-loud khi chuyển cấm.
// Vào building +1 attempt; attempts đã chạm cap mà vẫn yêu cầu building → throw
// (attempt 2 fail phải qua 'blocked', không có lần 3).
// HOI-25 slice 3 — DoD seam (mục 3): to='done' phải có extra.dod — {prMerged}
// (pollPrStates nhánh merged truyền tự động) HOẶC {pilotEvidence} (captain dev
// pilot flow, evidence note). Thiếu CẢ HAI → throw fail-loud — chặn headless/
// claude -p tự done khi chưa có chứng cứ (incident: rogue session tự done
// HOI-25 khi slice 2 chưa land). Message kèm identifier (ghi chú Captain duyệt).
// HOI-57 (8) CEO 15/11 — worker live giữ dispatch trong REG? ended_at NULL +
// hired <24h (row stale quá 24h bỏ qua, không chặn oan). Pure query — caller
// transitionTicket gate; bin/host dùng trực tiếp cũng được.
export function hasLiveWorkerForDispatch(
  db,
  dispatchId,
  { liveMs = 24 * 60 * 60_000, nowMs = Date.now() } = {}
) {
  if (!dispatchId) {
    return false
  }
  const r = db
    .prepare(
      'SELECT pane FROM workers WHERE dispatch = ? AND ended_at IS NULL AND hired_at > ? LIMIT 1'
    )
    .get(String(dispatchId), nowMs - liveMs)
  return Boolean(r)
}

export function transitionTicket(db, id, to, extra = {}) {
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  if (!row) {
    throw new Error(`transitionTicket: không thấy ticket ${id}`)
  }
  if (!canTransition(row.status, to, extra)) {
    throw new Error(`transitionTicket: chuyển cấm ${row.status} → ${to} (ticket ${id})`)
  }
  if (to === 'done') {
    const dod = extra.dod && typeof extra.dod === 'object' ? extra.dod : {}
    // HOI-57 seam 1: blocked→done đòi ĐÚNG chứng cứ PR merged — pilotEvidence
    // không đủ (blocked = đã fail 1 lần, chỉ merge thật mới cứu được).
    if (row.status === 'blocked' && !dod.prMerged) {
      throw new Error(
        `transitionTicket: blocked→done đòi DoD prMerged (ticket ${id}, ${row.identifier || id})`
      )
    }
    if (row.status !== 'blocked' && !dod.prMerged && !dod.pilotEvidence) {
      throw new Error(
        `transitionTicket: DoD thiếu: cần PR merged hoặc pilot evidence (ticket ${id}, ${row.identifier || id})`
      )
    }
  }
  // HOI-57 (7)+(8) CEO 15/11 — fence attempts-blocked:
  // (8) claim idempotent: ticket building ĐANG có worker live giữ dispatch →
  //     chặn claim fail-loud — caller chỉ wake đơn thuần, không đụng attempts.
  if (
    to === 'building' &&
    row.status === 'building' &&
    row.dispatch_id &&
    hasLiveWorkerForDispatch(db, row.dispatch_id)
  ) {
    throw new Error(
      `transitionTicket: claim idempotent — ticket ${
        row.identifier || id
      } đang có worker live giữ dispatch ${row.dispatch_id} — chỉ wake, không đụng attempts`
    )
  }
  // (7) building→building chỉ +1 attempts khi lane trước THẤT BẠI THẬT
  // (last_error có); double-claim trùng dispatch_id chỉ touch updated_at.
  // Lần đầu vào building (queued/planning→building) vẫn +1 như cũ.
  const sameDispatch =
    extra.dispatchId && row.dispatch_id && String(extra.dispatchId) === String(row.dispatch_id)
  const failedBefore = Boolean(String(row.last_error || '').trim())
  const bumpAttempt =
    to === 'building' && (row.status !== 'building' || (!sameDispatch && failedBefore))
  if (bumpAttempt && row.attempts >= ATTEMPTS_CAP) {
    throw new Error(
      `transitionTicket: attempts cap ${ATTEMPTS_CAP} chạm — ticket ${id} phải blocked, không retry`
    )
  }
  const attempts = bumpAttempt ? row.attempts + 1 : row.attempts
  db.prepare(`UPDATE tickets SET status = ?, attempts = ?,
    last_error = COALESCE(?, last_error),
    pr_url = COALESCE(?, pr_url), pr_state = COALESCE(?, pr_state),
    dispatch_id = COALESCE(?, dispatch_id),
    updated_at = ? WHERE id = ?`).run(
    to,
    attempts,
    extra.lastError ?? null,
    extra.prUrl ?? null,
    extra.prState ?? null,
    extra.dispatchId ?? null,
    Date.now(),
    id
  )
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(id))
}

// HOI-45 recycle bin: cancel qua lệnh `cancel <identifier> <lý do>` của CEO —
// bất kỳ non-terminal → canceled + lý do (KHÔNG xoá dữ liệu). Fail-loud khi
// terminal (done/blocked/canceled) — muốn hủy ticket done phải nói lại CEO.
export function cancelTicket(db, identifier, reason) {
  const row = db.prepare('SELECT * FROM tickets WHERE identifier = ?').get(identifier)
  if (!row) {
    throw new Error(`cancelTicket: không thấy ticket ${identifier}`)
  }
  if (!canTransition(row.status, 'canceled')) {
    throw new Error(`cancelTicket: hủy cấm từ ${row.status} (ticket ${identifier})`)
  }
  db.prepare(
    "UPDATE tickets SET status = 'canceled', cancel_reason = ?, updated_at = ? WHERE id = ?"
  ).run(String(reason || '').trim() || '(không có lý do)', Date.now(), row.id)
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(row.id))
}

// Reopen (HOI-45): canceled → queued, xoá lý do cancel (xét lại từ đầu).
export function reopenTicket(db, identifier) {
  const row = db.prepare('SELECT * FROM tickets WHERE identifier = ?').get(identifier)
  if (!row) {
    throw new Error(`reopenTicket: không thấy ticket ${identifier}`)
  }
  if (!canTransition(row.status, 'queued')) {
    throw new Error(
      `reopenTicket: chỉ reopen từ canceled (ticket ${identifier} đang ${row.status})`
    )
  }
  db.prepare(
    "UPDATE tickets SET status = 'queued', cancel_reason = NULL, updated_at = ? WHERE id = ?"
  ).run(Date.now(), row.id)
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(row.id))
}

// Autonomy v2 SLICE 2 — bot turn FAIL trên hand-off autonomy (host ghi qua
// bot-mention-handoff-host): attempts+1; chưa chạm cap → về queued (xoá
// dispatch để claim lại); chạm ATTEMPTS_CAP → blocked (last_error lý do —
// cùng semantics markBlocked của cron). Terminal (done/blocked/canceled) +
// pr_open (chờ PR merge) → no-op — không hồi sinh việc đã xong/đang chờ.
// id lạ → null.
const FAIL_REQUEUE_FROM = new Set(['queued', 'planning', 'building', 'review'])
export function failAutonomyTicket(db, id, reason) {
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  if (!row) {
    return null
  }
  if (!FAIL_REQUEUE_FROM.has(row.status)) {
    return rowToTicket(row)
  }
  const attempts = (Number(row.attempts) || 0) + 1
  const status = attempts >= ATTEMPTS_CAP ? 'blocked' : 'queued'
  db.prepare(
    'UPDATE tickets SET status = ?, attempts = ?, dispatch_id = NULL, last_error = ?, updated_at = ? WHERE id = ?'
  ).run(status, attempts, String(reason || 'bot turn fail'), Date.now(), id)
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(id))
}

// Seam stopAll (HOI-20 mục 9 — modal "Tắt + dừng việc đang dở"): ticket đang
// building/review của room → clear dispatch refs (không re-dispatch), status
// GIỮ NGUYÊN (việc dở hoàn tất — tắt = không hút thêm, pollTick guard enabled
// lo phần không hút). Trả số ticket bị đánh dấu.
export function stopActiveTickets(db, room) {
  const res = db
    .prepare(`UPDATE tickets SET dispatch_id = NULL, updated_at = ?
    WHERE room = ? AND status IN ('building','review')`)
    .run(Date.now(), room)
  return res.changes
}
