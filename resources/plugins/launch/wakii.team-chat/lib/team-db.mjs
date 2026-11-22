// team-chat.db — SQLite WAL nguồn sự thật DUY NHẤT (cutover DB-only CEO 10/11).
// Schema chốt: docs/superpowers/reports/sqlite-team-chat-migration-plan.md
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// DB sống trong APP DATA của Wakii (CEO ruling 10/11), KHÔNG ~/.claude/chat —
// không fallback chatDir. resolveDbPath/defaultDbPath sống ở claude-root.mjs
// (path domain) — import vào scope local (re-export-from không tạo binding
// local → initTeamDb rơi vào ReferenceError) + re-export giữ compat.
import { resolveDbPath, defaultDbPath } from './claude-root.mjs'
export { resolveDbPath, defaultDbPath }
// HOI-24 cụm 2d: kv key dedupe dùng chung nguồn — chống drift key inline.
import { ticketNotifKey } from './autonomy-notify.mjs'

const MIGRATIONS = [
  {
    version: 1,
    sql: `
CREATE TABLE rooms (
  id         TEXT PRIMARY KEY,
  worktree   TEXT,
  status     TEXT NOT NULL DEFAULT 'open',
  feature    TEXT, repo TEXT,
  meta       TEXT DEFAULT '{}',
  created_at INTEGER
);
CREATE INDEX idx_rooms_wt ON rooms(worktree) WHERE status='open';

CREATE TABLE messages (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  room    TEXT NOT NULL REFERENCES rooms(id),
  sender  TEXT NOT NULL,
  role    TEXT NOT NULL,
  kind    TEXT DEFAULT 'text',
  payload TEXT NOT NULL,
  ts      INTEGER NOT NULL
);
CREATE INDEX idx_msg_room_ts ON messages(room, ts);

CREATE TABLE workers (
  pane     TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  room     TEXT NOT NULL,
  provider TEXT DEFAULT 'claude',
  agent    TEXT,
  worktree TEXT, task TEXT, run TEXT, dispatch TEXT,
  hired_at INTEGER
);
CREATE INDEX idx_workers_room ON workers(room);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL, room TEXT, pane TEXT,
  payload TEXT, ts INTEGER
);
CREATE INDEX idx_events_room_ts ON events(room, ts);

CREATE TABLE ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL, pane TEXT, session TEXT,
  kind TEXT, payload TEXT, ts INTEGER
);
CREATE UNIQUE INDEX idx_ledger_session ON ledger(room, session) WHERE session <> '';

CREATE TABLE commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  payload TEXT NOT NULL,
  taken_at INTEGER
);

CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER);
`,
  },
  {
    // v2 (cutover DB-only 10/11): REG đầy đủ sống trong workers — endedAt của
    // pre-flight stale + meta cho field không cột hoá (repo, extra REG entry).
    version: 2,
    sql: `
ALTER TABLE workers ADD COLUMN ended_at INTEGER;
ALTER TABLE workers ADD COLUMN meta TEXT DEFAULT '{}';
`,
  },
  {
    // v3 (DB-only 10/11): dedup event của emit_event qua DB — eid sha1 trong
    // event_id (dedup trong DB); import cũ fill từ payload id.
    version: 3,
    sql: `
ALTER TABLE events ADD COLUMN event_id TEXT;
CREATE UNIQUE INDEX idx_events_eid ON events(event_id) WHERE event_id <> '';
`,
  },
  {
    // v4 (CEO 10/11): room PHẢI có worktree — xoá room floating (general giữ lại
    // bằng cách bind worktree active nếu có, không thì xoá luôn).
    version: 4,
    sql: `
DELETE FROM messages WHERE room IN (SELECT id FROM rooms WHERE worktree IS NULL OR worktree = '');
DELETE FROM rooms WHERE worktree IS NULL OR worktree = '';
`,
  },
  {
    // v5 (slice 1 AUTONOMY, spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
    // mục 3): bảng tickets — 1 issue task source = 1 ticket. provider = task
    // source kind (linear/jira/github-issues/github-projects — generic từ đầu);
    // UNIQUE(provider, issue_id) = dedupe cấp DB (poll chèn trùng → OR IGNORE
    // no-op); idx_tickets_active phục vụ check maxConcurrent (chưa terminal).
    version: 5,
    sql: `
CREATE TABLE tickets (
  id            TEXT PRIMARY KEY,
  room          TEXT NOT NULL REFERENCES rooms(id),
  provider      TEXT NOT NULL DEFAULT 'linear',
  issue_id      TEXT NOT NULL,
  identifier    TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued','planning','building','review','pr_open','done','blocked')),
  dispatch_id   TEXT,
  worktree      TEXT,
  pr_url        TEXT,
  pr_state      TEXT,
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_tickets_provider_issue ON tickets(provider, issue_id);
CREATE INDEX idx_tickets_room_status ON tickets(room, status);
CREATE INDEX idx_tickets_active ON tickets(room, status) WHERE status IN ('queued','planning','building','review');
`,
  },
  {
    // v6 (CEO 14/11 fix spam room): cột notified trên tickets — tin 🎟 đăng đúng
    // 1 lần/ticket qua claim nguyên tử ở DB (UPDATE ... WHERE notified = 0),
    // sống qua restart + đúng khi nhiều host cùng mở DB (set in-memory mất khi
    // restart và các host không thấy set của nhau → spam ×27-32).
    version: 6,
    sql: `
ALTER TABLE tickets ADD COLUMN notified INTEGER NOT NULL DEFAULT 0;
`,
  },
  {
    // v7 (HOI-41 slice 1): cột depends_on trên tickets — dependency graph dạng
    // TEXT comma-separated identifier ("HOI-40,HOI-42"); ticket blocked tự mở
    // thành planning khi TẤT CẢ tiền nhiệm done (logic hoá sẵn trong router).
    // Idempotent qua schema_migrations (chạy đúng 1 lần/DB).
    version: 7,
    sql: `
ALTER TABLE tickets ADD COLUMN depends_on TEXT;
`,
  },
  {
    // v8 (HOI-43): cột issue_url trên tickets — link issue nguồn cho tin briefing
    // room (nullable, ticket cũ để null → briefing bỏ dòng link).
    version: 8,
    sql: `
ALTER TABLE tickets ADD COLUMN issue_url TEXT;
`,
  },
  {
    // v9 (HOI-45 recycle bin, renumber từ v7 nhánh cũ — KHÔNG trùng tip v7/v8):
    // status 'canceled' + cột cancel_reason. CHECK là constraint tạo bảng →
    // phải rebuild tickets (copy nguyên dữ liệu, KHÔNG xoá gì); rebuild mang
    // đủ cột tip đã thêm (depends_on v7, issue_url v8) vì DROP TABLE mất cột;
    // index drop theo bảng → tạo lại đủ 3. DB preview của nhánh cũ đã đánh
    // dấu version 7 kiểu cũ sẽ bỏ sót depends_on — preview thải bỏ, chấp nhận.
    version: 9,
    sql: `
CREATE TABLE tickets_v9 (
  id            TEXT PRIMARY KEY,
  room          TEXT NOT NULL REFERENCES rooms(id),
  provider      TEXT NOT NULL DEFAULT 'linear',
  issue_id      TEXT NOT NULL,
  identifier    TEXT NOT NULL,
  title         TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued','planning','building','review','pr_open','done','blocked','canceled')),
  dispatch_id   TEXT,
  worktree      TEXT,
  pr_url        TEXT,
  pr_state      TEXT,
  attempts      INTEGER NOT NULL DEFAULT 0,
  last_error    TEXT,
  depends_on    TEXT,
  issue_url     TEXT,
  cancel_reason TEXT,
  notified      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
INSERT INTO tickets_v9
  (id, room, provider, issue_id, identifier, title, status, dispatch_id, worktree,
   pr_url, pr_state, attempts, last_error, depends_on, issue_url, notified, created_at, updated_at)
SELECT id, room, provider, issue_id, identifier, title, status, dispatch_id, worktree,
   pr_url, pr_state, attempts, last_error, depends_on, issue_url, notified, created_at, updated_at
FROM tickets;
DROP TABLE tickets;
ALTER TABLE tickets_v9 RENAME TO tickets;
CREATE UNIQUE INDEX idx_tickets_provider_issue ON tickets(provider, issue_id);
CREATE INDEX idx_tickets_room_status ON tickets(room, status);
CREATE INDEX idx_tickets_active ON tickets(room, status) WHERE status IN ('queued','planning','building','review');
`,
  },
  {
    // v10 (HOI-53 mục 2 — queue priority): cột priority trên tickets — số
    // priority Linear (0 none, 1 urgent, 2 high, 3 medium, 4 low). Chỉ dùng
    // cho THỨ TỰ nhặt (ORDER BY rank + created_at) — KHÔNG đổi claim logic.
    version: 10,
    sql: `
ALTER TABLE tickets ADD COLUMN priority INTEGER;
`,
  },
  {
    // v11 (HOI-55 slice D): cột archived_at — done ticket "xoá" thành archive
    // (UPDATE archived_at = <ts>), KHÔNG xoá dữ liệu; mọi view mặc định lọc
    // archived_at = 0, lệnh xem lịch sử --archived mới thấy. Idempotent qua
    // schema_migrations; DB prod đang chạy → default 0 không đụng row cũ.
    version: 11,
    sql: `
ALTER TABLE tickets ADD COLUMN archived_at INTEGER NOT NULL DEFAULT 0;
`,
  },
  {
    // v12 (HOI-56): bảng gates — plan-gate DB cứng. Worker `team-chat plan` tạo
    // row pending; captain `team-orch gate-resolve --plan` duyệt → approved.
    // Hook PreToolUse (plan-gate-db-hook) đọc theo worktree trước khi cho ghi
    // file code. IF NOT EXISTS: bin team-chat tạo table trước migration (bin
    // chạy tay trước khi plugin init) — migration chỉ ghi dấu version.
    version: 12,
    sql: `
CREATE TABLE IF NOT EXISTS gates (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL DEFAULT 'plan',
  worktree   TEXT NOT NULL,
  pane       TEXT,
  task       TEXT,
  room       TEXT,
  status     TEXT NOT NULL DEFAULT 'pending',
  plan       TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_gates_worktree ON gates(worktree, created_at);
`,
  },
  {
    // v13 (HOI-76): TIMELINE ticket — trigger chốt mọi đổi status của tickets
    // vào events (kind='ticket.timeline') bất kể writer nào (cron/watchdog/bin/
    // bot) — hết query SQL tay khi hỏi "ticket X đến đâu". WHEN chặn no-op
    // (status mới = cũ). json_object: JSON1 có sẵn trong sqlite bundle.
    version: 13,
    sql: `
CREATE TRIGGER IF NOT EXISTS trg_tickets_status_timeline
AFTER UPDATE OF status ON tickets
WHEN COALESCE(OLD.status, '') <> COALESCE(NEW.status, '')
BEGIN
  INSERT INTO events (kind, room, pane, payload, ts)
  VALUES (
    'ticket.timeline',
    NEW.room,
    NEW.dispatch_id,
    json_object('ticket', NEW.identifier, 'stage', COALESCE(NEW.status, ''), 'from', COALESCE(OLD.status, '')),
    CAST(strftime('%s', 'now') AS INTEGER) * 1000
  );
END;
CREATE INDEX IF NOT EXISTS idx_events_kind_ts ON events(kind, ts);
`,
  },
]

// ── Plan-gate (HOI-56): gate row = nguồn sự thật duy nhất cho hook chặn ghi ──
// createPlanGate → pending · approvePlanGate → approved · latestGateForWorktree
// = câu query hook dùng (gate MỚI NHẤT theo worktree — approve gate cũ không
// mở lane sau khi worker post plan mới).
export function createPlanGate(db, { worktree, pane, task, room, plan, createdBy, nowMs = Date.now() }) {
  if (!worktree) throw new Error('createPlanGate: worktree bắt buộc')
  const id = `pg-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  db.prepare(
    `INSERT INTO gates (id, kind, worktree, pane, task, room, status, plan, created_by, created_at)
     VALUES (?, 'plan', ?, ?, ?, ?, 'pending', ?, ?, ?)`
  ).run(id, worktree, pane ?? null, task ?? null, room ?? null, plan ?? null, createdBy ?? null, nowMs)
  return latestGateById(db, id)
}

export function latestGateById(db, id) {
  return db.prepare('SELECT * FROM gates WHERE id = ?').get(id) ?? null
}

export function latestGateForWorktree(db, worktree) {
  return (
    db.prepare('SELECT * FROM gates WHERE worktree = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(worktree) ??
    null
  )
}

export function approvePlanGate(db, id, nowMs = Date.now()) {
  return (
    db.prepare(`UPDATE gates SET status = 'approved', resolved_at = ? WHERE id = ? AND kind = 'plan'`).run(nowMs, id)
      .changes > 0
  )
}

// ── State machine tickets (spec mục 3) — pure, không đụng DB ──
// queued → planning → building → review → pr_open → done; bất kỳ non-terminal
// → blocked. Self-loop building→building = retry (mỗi lần vào building +1
// attempt, cap 2 — attempt 2 fail → blocked qua captain/poll, không retry nữa).
// HOI-45 recycle bin: bất kỳ non-terminal → canceled (lệnh `cancel` của CEO,
// kèm lý do); canceled → queued là đường reopen DUY NHẤT từ terminal.
export const TICKET_STATES = ['queued', 'planning', 'building', 'review', 'pr_open', 'done', 'blocked', 'canceled']
export const TERMINAL_STATES = ['done', 'blocked', 'canceled']
const FORWARD_EDGES = new Set([
  'queued>planning', 'planning>building', 'building>review', 'review>pr_open', 'pr_open>done',
])

export function canTransition(from, to, extra = {}) {
  if (!TICKET_STATES.includes(from) || !TICKET_STATES.includes(to)) return false
  if (from === 'canceled') return to === 'queued' // reopen — đường thoát terminal duy nhất
  if (TERMINAL_STATES.includes(from)) {
    // HOI-57 seam 1: blocked → done duy nhất khi chứng cứ PR merged
    // (extra.dod.prMerged — pollPrStates nhánh blocked+merged truyền tự động).
    return from === 'blocked' && to === 'done' && !!(extra.dod && extra.dod.prMerged)
  }
  if (to === 'blocked' || to === 'canceled') return true
  if (from === 'building' && to === 'building') return true // retry, đếm attempt
  return FORWARD_EDGES.has(from + '>' + to)
}

const ATTEMPTS_CAP = 2

function rowToTicket(r) {
  return {
    id: r.id, room: r.room, provider: r.provider, issueId: r.issue_id,
    identifier: r.identifier, title: r.title, status: r.status,
    dispatchId: r.dispatch_id, worktree: r.worktree,
    prUrl: r.pr_url, prState: r.pr_state,
    issueUrl: r.issue_url || '',
    priority: r.priority ?? null,
    attempts: r.attempts, lastError: r.last_error,
    cancelReason: r.cancel_reason ?? null,
    archivedAt: r.archived_at ?? 0,
    notified: r.notified,
    createdAt: r.created_at, updatedAt: r.updated_at,
  }
}

// HOI-53 mục 2 — rank thuần cho thứ tự nhặt queue: urgent (1) trước, high (2)
// sau, phần còn lại (0/3/4/null = none/medium/low/thiếu) chung một bậc. Tie
// cùng bậc → caller ORDER BY created_at ASC (ticket cũ trước).
export function ticketPriorityRank(priority) {
  if (priority === 1) return 0
  if (priority === 2) return 1
  return 2
}

// SQL ORDER fragment dùng chung (mục 2 AC: cột priority vào query ORDER) —
// CASE khớp ticketPriorityRank; caller nhét vào ORDER BY của query queue.
const PRIORITY_ORDER_SQL = "CASE WHEN priority = 1 THEN 0 WHEN priority = 2 THEN 1 ELSE 2 END"

// INSERT OR IGNORE — trùng (provider, issue_id) trả null (dedupe cấp DB, S2).
export function insertTicket(db, t) {
  const id = t.id || crypto.randomUUID()
  const now = Date.now()
  const res = db.prepare(`INSERT OR IGNORE INTO tickets
    (id, room, provider, issue_id, identifier, title, status, dispatch_id, worktree, issue_url, priority, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?)`)
    .run(id, t.room, t.provider || 'linear', t.issueId, t.identifier, t.title || '',
      t.dispatchId ?? null, t.worktree ?? null, t.issueUrl ?? null, t.priority ?? null, t.createdAt ?? now, now)
  if (res.changes === 0) return null
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(id))
}

export function getTicket(db, id) {
  const r = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  return r ? rowToTicket(r) : null
}

// Ticket chưa terminal — nguồn đếm cho check maxConcurrent (spec mục 3).
// HOI-55 slice D: default views lọc archived (archived_at = 0).
export function listActiveTickets(db, room) {
  return db.prepare(`SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status IN
    ('queued','planning','building','review') ORDER BY created_at`).all(room).map(rowToTicket)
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
  return db.prepare(`SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND (
      (status = 'queued' AND dispatch_id IS NULL) OR (${staleSql})
    ) ORDER BY ${PRIORITY_ORDER_SQL}, created_at`).all(...args).map(rowToTicket)
}

// Guard chống lặp re-wake building stale: claim kv nguyên tử 1 lần/BATCH —
// key gồm room + id:updated_at từng ticket; ticket đổi state (updated_at đổi)
// → signature đổi → được wake lại. Multi-host an toàn như claimRoomPolicyPosted.
export function claimRewakeBatch(db, room, tickets) {
  const sig = tickets.map((t) => t.id + ':' + t.updatedAt).sort().join('|')
  const res = db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run('team.chat.autonomy.rewake.' + room + '.' + sig, '1', Date.now())
  return res.changes > 0
}

// Claim đăng tin 🎟 1 lần/ticket — nguyên tử ở cấp SQL: nhiều host cùng mở DB
// chỉ 1 host thắng (changes > 0), các host còn lại skip. Sống qua restart.
export function claimTicketNotified(db, id) {
  const res = db.prepare('UPDATE tickets SET notified = 1, updated_at = ? WHERE id = ? AND notified = 0')
    .run(Date.now(), id)
  return res.changes > 0
}

// Claim atomic ticket (task A, CEO 15/11): worker cướp ticket queued → planning
// — nguyên tử cấp SQL theo identifier: 2 claim liên tiếp chỉ 1 thắng
// (changes > 0), thua KHÔNG phải lỗi (ticket đã người nhận hoặc hết queued).
export function claimTicketAtomic(db, identifier) {
  const res = db.prepare(`UPDATE tickets SET status = 'planning',
    updated_at = strftime('%s','now') * 1000 WHERE identifier = ? AND status = 'queued'`)
    .run(identifier)
  return res.changes > 0
}

// Claim đăng POLICY autonomy 1 lần/room — kv key bền vững (restart + multi-host
// an toàn như claimTicketNotified).
export function claimRoomPolicyPosted(db, room) {
  const res = db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run('team.chat.autonomy.policy_posted.' + room, '1', Date.now())
  return res.changes > 0
}

// HOI-57 seam 2 — counter respawn của cron ngủ: key CỐ Ý có thêm segment
// ('.cron.respawn.' + room) nên KHÔNG khớp pattern xoá
// 'team.chat.autonomy.cron.<room>.%' của clearCronState — sống qua disband,
// cron chỉ thức lại khi bump mới hơn mốc sleep.
const CRON_RESPAWN_PREFIX = 'team.chat.autonomy.cron.respawn.'

export function bumpCronRespawn(db, room) {
  db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(CRON_RESPAWN_PREFIX + room, String(Date.now()), Date.now())
}

export function readCronRespawnAt(db, room) {
  const r = db.prepare('SELECT updated_at FROM kv WHERE key = ?').get(CRON_RESPAWN_PREFIX + room)
  return r ? r.updated_at : 0
}

// HOI-21 mục 8: claim notification hệ thống 1 lần/ticket/state (blocked, pr_open)
// — kv key qua ticketNotifKey (lib/autonomy-notify.mjs), nguyên tử như policy claim.
export function claimTicketStateNotified(db, ticketId, state) {
  const res = db.prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(ticketNotifKey(ticketId, state), '1', Date.now())
  return res.changes > 0
}

// HOI-24 cụm 2a: pending announce — tin 🎟 claim thắng nhưng appendLine fail →
// lưu kv để tick kế retry CHỈ phần append (claim không chạy lại, không double-post).
const PENDING_ANNOUNCE_PREFIX = 'autonomy.pending_announce.'

export function savePendingAnnounce(db, ticketId, room, text) {
  db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
    .run(PENDING_ANNOUNCE_PREFIX + ticketId, JSON.stringify({ room, text }), Date.now())
}

export function listPendingAnnounces(db) {
  return db.prepare("SELECT key, value FROM kv WHERE key LIKE ? ORDER BY updated_at")
    .all(PENDING_ANNOUNCE_PREFIX + '%')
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
  return db.prepare(`SELECT * FROM tickets WHERE room = ? AND archived_at = 0 AND status IN (${placeholders}) ORDER BY updated_at`)
    .all(room, ...states).map(rowToTicket)
}

// HOI-55 slice D — archive + lịch sử: done ticket cũ hơn olderThanMs (default
// 24h) → archived_at = now (KHÔNG xoá dữ liệu). Trả số row archive.
export function archiveDoneTickets(db, room, { olderThanMs = 24 * 60 * 60_000, nowMs = Date.now() } = {}) {
  const res = db.prepare(`UPDATE tickets SET archived_at = ?
    WHERE room = ? AND status = 'done' AND archived_at = 0 AND updated_at < ?`)
    .run(nowMs, room, nowMs - olderThanMs)
  return res.changes
}

// Lịch sử ticket: default chỉ row chưa archived; opts.archived = true → cả
// archived (lệnh xem lịch sử --archived). Cũ nhất trước.
export function listTicketsHistory(db, room, { archived = false } = {}) {
  const filter = archived ? '' : ' AND archived_at = 0'
  return db.prepare(`SELECT * FROM tickets WHERE room = ?${filter} ORDER BY created_at`)
    .all(room).map(rowToTicket)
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
export function hasLiveWorkerForDispatch(db, dispatchId, { liveMs = 24 * 60 * 60_000, nowMs = Date.now() } = {}) {
  if (!dispatchId) return false
  const r = db.prepare('SELECT pane FROM workers WHERE dispatch = ? AND ended_at IS NULL AND hired_at > ? LIMIT 1')
    .get(String(dispatchId), nowMs - liveMs)
  return Boolean(r)
}

export function transitionTicket(db, id, to, extra = {}) {
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id)
  if (!row) throw new Error('transitionTicket: không thấy ticket ' + id)
  if (!canTransition(row.status, to, extra)) {
    throw new Error('transitionTicket: chuyển cấm ' + row.status + ' → ' + to + ' (ticket ' + id + ')')
  }
  if (to === 'done') {
    const dod = extra.dod && typeof extra.dod === 'object' ? extra.dod : {}
    // HOI-57 seam 1: blocked→done đòi ĐÚNG chứng cứ PR merged — pilotEvidence
    // không đủ (blocked = đã fail 1 lần, chỉ merge thật mới cứu được).
    if (row.status === 'blocked' && !dod.prMerged) {
      throw new Error('transitionTicket: blocked→done đòi DoD prMerged (ticket ' + id + ', ' + (row.identifier || id) + ')')
    }
    if (row.status !== 'blocked' && !dod.prMerged && !dod.pilotEvidence) {
      throw new Error('transitionTicket: DoD thiếu: cần PR merged hoặc pilot evidence (ticket ' + id + ', ' + (row.identifier || id) + ')')
    }
  }
  // HOI-57 (7)+(8) CEO 15/11 — fence attempts-blocked:
  // (8) claim idempotent: ticket building ĐANG có worker live giữ dispatch →
  //     chặn claim fail-loud — caller chỉ wake đơn thuần, không đụng attempts.
  if (to === 'building' && row.status === 'building' && row.dispatch_id
    && hasLiveWorkerForDispatch(db, row.dispatch_id)) {
    throw new Error('transitionTicket: claim idempotent — ticket ' + (row.identifier || id)
      + ' đang có worker live giữ dispatch ' + row.dispatch_id + ' — chỉ wake, không đụng attempts')
  }
  // (7) building→building chỉ +1 attempts khi lane trước THẤT BẠI THẬT
  // (last_error có); double-claim trùng dispatch_id chỉ touch updated_at.
  // Lần đầu vào building (queued/planning→building) vẫn +1 như cũ.
  const sameDispatch = extra.dispatchId && row.dispatch_id
    && String(extra.dispatchId) === String(row.dispatch_id)
  const failedBefore = Boolean(String(row.last_error || '').trim())
  const bumpAttempt = to === 'building' && (row.status !== 'building' || (!sameDispatch && failedBefore))
  if (bumpAttempt && row.attempts >= ATTEMPTS_CAP) {
    throw new Error('transitionTicket: attempts cap ' + ATTEMPTS_CAP + ' chạm — ticket ' + id + ' phải blocked, không retry')
  }
  const attempts = bumpAttempt ? row.attempts + 1 : row.attempts
  db.prepare(`UPDATE tickets SET status = ?, attempts = ?,
    last_error = COALESCE(?, last_error),
    pr_url = COALESCE(?, pr_url), pr_state = COALESCE(?, pr_state),
    dispatch_id = COALESCE(?, dispatch_id),
    updated_at = ? WHERE id = ?`)
    .run(to, attempts, extra.lastError ?? null, extra.prUrl ?? null, extra.prState ?? null,
      extra.dispatchId ?? null, Date.now(), id)
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(id))
}

// HOI-45 recycle bin: cancel qua lệnh `cancel <identifier> <lý do>` của CEO —
// bất kỳ non-terminal → canceled + lý do (KHÔNG xoá dữ liệu). Fail-loud khi
// terminal (done/blocked/canceled) — muốn hủy ticket done phải nói lại CEO.
export function cancelTicket(db, identifier, reason) {
  const row = db.prepare('SELECT * FROM tickets WHERE identifier = ?').get(identifier)
  if (!row) throw new Error('cancelTicket: không thấy ticket ' + identifier)
  if (!canTransition(row.status, 'canceled')) {
    throw new Error('cancelTicket: hủy cấm từ ' + row.status + ' (ticket ' + identifier + ')')
  }
  db.prepare("UPDATE tickets SET status = 'canceled', cancel_reason = ?, updated_at = ? WHERE id = ?")
    .run(String(reason || '').trim() || '(không có lý do)', Date.now(), row.id)
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(row.id))
}

// Reopen (HOI-45): canceled → queued, xoá lý do cancel (xét lại từ đầu).
export function reopenTicket(db, identifier) {
  const row = db.prepare('SELECT * FROM tickets WHERE identifier = ?').get(identifier)
  if (!row) throw new Error('reopenTicket: không thấy ticket ' + identifier)
  if (!canTransition(row.status, 'queued')) {
    throw new Error('reopenTicket: chỉ reopen từ canceled (ticket ' + identifier + ' đang ' + row.status + ')')
  }
  db.prepare("UPDATE tickets SET status = 'queued', cancel_reason = NULL, updated_at = ? WHERE id = ?")
    .run(Date.now(), row.id)
  return rowToTicket(db.prepare('SELECT * FROM tickets WHERE id = ?').get(row.id))
}

// Seam stopAll (HOI-20 mục 9 — modal "Tắt + dừng việc đang dở"): ticket đang
// building/review của room → clear dispatch refs (không re-dispatch), status
// GIỮ NGUYÊN (việc dở hoàn tất — tắt = không hút thêm, pollTick guard enabled
// lo phần không hút). Trả số ticket bị đánh dấu.
export function stopActiveTickets(db, room) {
  const res = db.prepare(`UPDATE tickets SET dispatch_id = NULL, updated_at = ?
    WHERE room = ? AND status IN ('building','review')`)
    .run(Date.now(), room)
  return res.changes
}

// Mỗi process 1 connection (WAL + busy_timeout 5000) — ghi serialize, không fail ngay.
export function initTeamDb(dbPath = defaultDbPath()) {
  mkdirSync(dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  // busy_timeout TRƯỚC journal_mode: đổi WAL cần write-lock — nhiều process mở
  // cùng lúc (bins + 2 host) thì WAL-first nổ SQLITE_BUSY ngay khi connect.
  db.exec('PRAGMA busy_timeout=5000')
  db.exec('PRAGMA journal_mode=WAL')
  db.exec('PRAGMA foreign_keys=ON')
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at INTEGER NOT NULL
  )`)
  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version)
  )
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue
    db.exec('BEGIN')
    try {
      db.exec(m.sql)
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(m.version, Date.now())
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  return db
}

// REG upsert theo pane — hết wipe full-file rewrite.
export function upsertWorker(db, w) {
  db.prepare(`INSERT INTO workers (pane, name, room, provider, agent, worktree, task, run, dispatch, hired_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pane) DO UPDATE SET
      name=excluded.name, room=excluded.room, provider=excluded.provider,
      agent=excluded.agent, worktree=excluded.worktree, task=excluded.task,
      run=excluded.run, dispatch=excluded.dispatch`)
    .run(w.pane, w.name, w.room, w.provider ?? 'claude', w.agent ?? null, w.worktree ?? null,
      w.task ?? null, w.run ?? null, w.dispatch ?? null, w.hired_at ?? Date.now())
}

// ── HOI-58 — registration pane khoá theo room GỐC (CEO 15/11: select worktree
// trong panel làm registration captain flip room sau restart; DB workers có
// 2 row captain lệch). Live row = ended_at IS NULL + hired_at <24h tuổi.

function workerRowOf(db, pane) {
  return db.prepare('SELECT * FROM workers WHERE pane = ?').get(pane) ?? null
}

// Row theo pane, match prefix 2 chiều (parity paneMatches — REG key có thể
// dạng ngắn so handle full UUID) giữa các row LIVE.
function liveRowsForPane(db, pane, { ttlMs = 24 * 60 * 60_000, nowMs = Date.now() } = {}) {
  // Chỉ row CAPTAIN — đăng ký khoá room là của captain; row worker cùng tiền tố
  // pane không được chặn adopt/guard.
  const rows = db.prepare("SELECT * FROM workers WHERE ended_at IS NULL AND name = 'captain' AND hired_at > ?").all(nowMs - ttlMs)
  return rows.filter((r) => {
    const a = String(r.pane || '')
    const b = String(pane || '')
    return Boolean(a && b) && (a === b || a.startsWith(b) || b.startsWith(a))
  })
}

// Row live hiện tại của pane (room gốc khi có nhiều row — row hired cũ nhất).
export function liveRegistrationOf(db, pane, opts = {}) {
  const rows = liveRowsForPane(db, pane, opts).sort((x, y) => (x.hired_at || 0) - (y.hired_at || 0))
  return rows[0] ?? null
}

// Guard adopt/re-register: pane live trực room khác → chặn (khoá room gốc).
export function guardPaneRoomFlip(db, pane, newRoom, opts = {}) {
  const row = liveRegistrationOf(db, pane, opts)
  if (row && (row.room || 'general') !== String(newRoom)) return { ok: false, currentRoom: row.room || 'general' }
  return { ok: true, currentRoom: row ? (row.room || 'general') : null }
}

// Upsert row captain CÓ guard: pane live trực room khác → KHÔNG flip (trả
// {ok:false, currentRoom}); cùng room / chưa có row / row ended / stale quá
// 24h → upsert (respawn same pane xoá ended_at + refresh hired_at). Sau upsert
// dọn row ma: row captain live KHÁC của cùng pane (pane-key lệch) → end.
export function upsertCaptainRow(db, pane, room, worktree, { nowMs = Date.now() } = {}) {
  const g = guardPaneRoomFlip(db, pane, room, { nowMs })
  if (!g.ok) return { ok: false, currentRoom: g.currentRoom }
  db.prepare(`INSERT INTO workers (pane, name, room, provider, worktree, hired_at)
    VALUES (?, 'captain', ?, 'claude', ?, ?)
    ON CONFLICT(pane) DO UPDATE SET name = 'captain', room = excluded.room,
      worktree = excluded.worktree, hired_at = excluded.hired_at, ended_at = NULL`)
    .run(pane, room, worktree || '', nowMs)
  // Dọn row ma cùng pane (pane-key lệch không khớp ON CONFLICT): row live khác
  // pane-key này → end (giữ row vừa upsert).
  const b = String(pane || '')
  for (const r of liveRowsForPane(db, pane, { nowMs })) {
    if (String(r.pane) !== b && r.name === 'captain' && r.room !== String(room)) {
      db.prepare('UPDATE workers SET ended_at = ? WHERE pane = ?').run(nowMs, r.pane)
    }
  }
  return { ok: true }
}

// Release 🔓 room: end mọi row captain LIVE của room — lối thoát của guard
// flip (CEO release room cũ rồi mới adopt pane sang room khác được). KHÔNG
// xoá dữ liệu, chỉ end; trả số row end.
export function releaseCaptainRows(db, room, { nowMs = Date.now() } = {}) {
  const r = db.prepare("UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL").run(nowMs, room)
  return r.changes
}

// Dọn row ma captain: pane có ≥2 row captain live (pane-key có thể lệch —
// short handle vs full UUID, match prefix 2 chiều như paneMatches) → giữ row
// hired CŨ NHẤT (room gốc — registration đầu tiên), end còn lại. Trả số row end.
export function cleanupGhostCaptainRows(db, { nowMs = Date.now(), ttlMs = 24 * 60 * 60_000 } = {}) {
  const rows = db.prepare("SELECT pane, name, room, hired_at FROM workers WHERE name = 'captain' AND ended_at IS NULL AND hired_at > ?")
    .all(nowMs - ttlMs)
  const sorted = rows
    .filter((r) => String(r.pane || ''))
    .sort((x, y) => (x.hired_at || 0) - (y.hired_at || 0))
  const keptPanes = [] // đại diện mỗi cụm pane đã giữ (row cũ nhất)
  let ended = 0
  for (const r of sorted) {
    const p = String(r.pane)
    const dup = keptPanes.some((k) => k === p || k.startsWith(p) || p.startsWith(k))
    if (dup) {
      db.prepare('UPDATE workers SET ended_at = ? WHERE pane = ?').run(nowMs, r.pane)
      ended++
      continue
    }
    keptPanes.push(p)
  }
  return ended
}

// Row worker theo pane (exact) — test + caller debug.
export function getWorkerRow(db, pane) {
  return workerRowOf(db, pane)
}

// Thứ tự thật theo id (ts có thể trùng ms) — trả cũ→mới.
export function tailMessages(db, room, n = 20) {
  return db.prepare('SELECT * FROM messages WHERE room = ? ORDER BY id DESC LIMIT ?')
    .all(room, n)
    .reverse()
}

// Command queue at-least-once: nhận những hàng chưa taken, đánh dấu taken_at —
// hết last-write-wins của roomCmd single-slot.
export function takeCommands(db, limit = 1) {
  return db.prepare(`UPDATE commands SET taken_at = ?
    WHERE id IN (SELECT id FROM commands WHERE taken_at IS NULL ORDER BY id LIMIT ?)
    RETURNING id, action, payload`)
    .all(Date.now(), limit)
}

// ── Mirror helpers (task_d1f593d88eb0) — giờ chỉ phục vụ import JSON cũ một lần ──

// Singleton lazy-init — init fail (path bại, đĩa đầy) trả null, KHÔNG cache lỗi
// (tick kế thử lại). Cache duy nhất success để các mirror dùng chung 1 connection.
let dbSingleton = null
let dbLogger = null
// Log kênh cho init/read fail (main.mjs set orca.log) — hết swallow câm:
// init fail mỗi tick retry + log throttle 60s/lần cùng lý do.
let dbLastError = { msg: '', at: 0 }
export function setTeamDbLogger(fn) { dbLogger = typeof fn === 'function' ? fn : null }
function dbLogFail(where, e) {
  const msg = (e && (e.message || e)) || 'unknown'
  const now = Date.now()
  if (dbLogger && (msg !== dbLastError.msg || now - dbLastError.at > 60000)) {
    dbLastError = { msg, at: now }
    try { dbLogger('[team-db] ' + where + ' FAIL db=' + defaultDbPath() + ' — ' + msg) } catch { /* log best-effort */ }
  }
}

export function getTeamDb() {
  if (dbSingleton) return dbSingleton
  try {
    dbSingleton = initTeamDb()
    // Log path ĐÚNG FILE worker mở — đối chiếu rooms.DB 15 room của captain
    // với file worker resolve (nghi ORCA_APP_DATA dev app → file khác).
    if (dbLogger) { try { dbLogger('[team-db] init OK db=' + defaultDbPath()) } catch { /* log best-effort */ } }
    return dbSingleton
  } catch (e) {
    dbLogFail('initTeamDb', e)
    return null
  }
}

// Mirror best-effort: DB hỏng KHÔNG được làm chết luồng JSON (chat vẫn chạy).
export function withTeamDb(fn) {
  try {
    const db = getTeamDb()
    if (!db) dbLogFail('withTeamDb:no-db', new Error('getTeamDb trả null — init fail thấy log initTeamDb FAIL'))
    else fn(db)
  } catch (e) { dbLogFail('withTeamDb:fn', e) }
}

// Room phải tồn tại trước message (FK ON). CEO 10/11: room PHẢI có worktree —
// KHÔNG tự tạo room floating; room chưa có trong DB → message bỏ qua (caller
// có room hợp lệ từ registry/DB mới gọi đến đây).
export function ensureRoom(db, id, worktree) {
  if (!worktree) return
  db.prepare('INSERT OR IGNORE INTO rooms (id, worktree, status, created_at) VALUES (?, ?, ?, ?)')
    .run(id, worktree, 'open', Date.now())
}

export function insertMessage(db, m) {
  db.prepare('INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, ?, ?, ?)')
    .run(m.room, String(m.from || 'unknown').slice(0, 40), String(m.role || 'system').slice(0, 12),
      m.kind || 'text', JSON.stringify({ text: String(m.text || '').slice(0, 4000) }), m.at || Date.now())
}

// Purge room (panel purgeMessages) — xoá đúng room, room khác giữ nguyên.
export function deleteRoomMessages(db, room) {
  db.prepare('DELETE FROM messages WHERE room = ?').run(room)
}

// Tin 🔄 poll gần nhất của room (drill-down panel, HOI-24): lọc theo cửa sổ
// ts thay vì quét toàn bộ messages — idx_msg_room_ts phủ (room, ts).
export function recentPollMessages(db, room, { sinceMs = 0, limit = 5 } = {}) {
  return db.prepare("SELECT payload, ts FROM messages WHERE room = ? AND payload LIKE '%🔄 poll:%' AND ts >= ? ORDER BY id DESC LIMIT ?")
    .all(room, sinceMs, limit)
    .map((m) => {
      let text = ''
      try { text = JSON.parse(m.payload).text ?? '' } catch { text = String(m.payload ?? '') }
      return { text, at: m.ts }
    })
}

// HOI-54 — room search full-text v1: LIKE escape trên json_extract(payload,
// '$.text') (search ĐÚNG text tin, không dính key JSON). FTS5 là upgrade path
// (cần migration + trigger đồng bộ) — DB ~1MB, idx_msg_room_ts + scan room là đủ.
export function searchMessages(db, room, query, { limit = 50 } = {}) {
  const q = String(query || '').trim()
  if (!q) return []
  const escaped = q.replace(/[\\%_]/g, (c) => '\\' + c)
  return db.prepare(`SELECT id, sender, role, kind, payload, ts FROM messages
    WHERE room = ? AND json_valid(payload) AND json_extract(payload, '$.text') LIKE '%' || ? || '%' ESCAPE '\\'
    ORDER BY ts DESC LIMIT ?`)
    .all(room, escaped, limit)
    .map((m) => {
      let text = ''
      try { text = JSON.parse(m.payload).text ?? '' } catch { text = String(m.payload ?? '') }
      return { id: m.id, sender: m.sender, role: m.role, kind: m.kind, text, ts: m.ts }
    })
}

// Xoá HOÀN TOÀN room (CEO 10/11): xoá messages + xoá row room — không soft-delete.
export function deleteRoomHard(db, room) {
  db.prepare('DELETE FROM messages WHERE room = ?').run(room)
  db.prepare('DELETE FROM rooms WHERE id = ?').run(room)
}

export function upsertRoom(db, r) {
  db.prepare(`INSERT INTO rooms (id, worktree, status, feature, repo, meta, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      worktree=excluded.worktree, status=excluded.status, feature=excluded.feature,
      repo=excluded.repo, meta=excluded.meta`)
    .run(r.id, r.worktree ?? null, r.status ?? 'open', r.feature ?? null, r.repo ?? null,
      r.meta ?? '{}', r.created_at ?? Date.now())
}

// Import JSON cũ → bảng rooms: upsert hết + mark room đã biến mất khỏi JSON
// là 'deleted'. CHỈ gọi từ team-db-import (nguồn JSON một lần, archive sau).
export function syncRoomsFromJson(db, rooms) {
  for (const [id, m] of Object.entries(rooms || {})) {
    if (!m || typeof m !== 'object') continue
    upsertRoom(db, { id, worktree: m.worktree, status: m.status || 'open',
      feature: m.feature, repo: m.repo, meta: '{}', created_at: m.createdAt })
  }
  const jsonIds = new Set(Object.keys(rooms || {}))
  for (const row of db.prepare('SELECT id FROM rooms').all()) {
    if (!jsonIds.has(row.id)) {
      db.prepare('UPDATE rooms SET status = ? WHERE id = ?').run('deleted', row.id)
    }
  }
}

export function deleteWorker(db, pane) {
  db.prepare('DELETE FROM workers WHERE pane = ?').run(pane)
}

// Import JSON cũ → bảng workers: upsert hết + xoá pane đã biến mất khỏi JSON.
// CHỈ gọi từ team-db-import (nguồn JSON một lần, archive sau).
export function syncWorkersFromJson(db, reg) {
  for (const [pane, e] of Object.entries(reg || {})) {
    if (!e || typeof e !== 'object' || !e.name || !e.room) continue
    upsertWorker(db, { pane, name: e.name, room: e.room, provider: e.provider,
      agent: e.agent, worktree: e.worktree, task: e.task, run: e.run,
      dispatch: e.dispatch, hired_at: e.at || e.hired_at })
  }
  const jsonPanes = new Set(Object.keys(reg || {}))
  for (const row of db.prepare('SELECT pane FROM workers').all()) {
    if (!jsonPanes.has(row.pane)) deleteWorker(db, row.pane)
  }
}

export function insertEvent(db, e) {
  db.prepare('INSERT INTO events (kind, room, pane, payload, ts) VALUES (?, ?, ?, ?, ?)')
    .run(e.kind, e.room ?? null, e.pane ?? null,
      e.payload ? JSON.stringify(e.payload) : null, e.ts || Date.now())
}

export function appendLedger(db, l) {
  db.prepare('INSERT OR IGNORE INTO ledger (room, pane, session, kind, payload, ts) VALUES (?, ?, ?, ?, ?, ?)')
    .run(l.room, l.pane ?? null, l.session ?? '', l.kind ?? null,
      l.payload ? JSON.stringify(l.payload) : null, l.ts || Date.now())
}

export function enqueueCommand(db, action, payload) {
  db.prepare('INSERT INTO commands (action, payload) VALUES (?, ?)')
    .run(action, JSON.stringify(payload ?? {}))
}

// ── Cutover DB-only (CEO 10/11): DB là kho duy nhất — JSON/JSONL chỉ là nguồn
// import một lần (forge-p2-import), không ghi nữa. Node đọc/ghi qua seams dưới.

export function appendMessageDb(db, msg) {
  const channel = String(msg.channel || 'general').slice(0, 32).replace(/-+$/, '')
  // CEO 10/11: room PHẢI có worktree — caller truyền msg.worktree (panel/bin
  // lấy từ room registry); không có worktree → không tự tạo room floating.
  ensureRoom(db, channel, msg.worktree)
  insertMessage(db, { room: channel, from: msg.from, role: msg.role, text: msg.text, at: msg.at })
}

// Tail toàn bus (cùng shape dòng JSONL cũ để panel/bins không đổi format),
// cắt CŨ NHẤT trước khi payload vượt cap slot host 256KB.
export function readTailDb(db, capBytes = 240 * 1024) {
  const rows = db.prepare('SELECT room, sender, role, payload, ts FROM messages ORDER BY ts, id').all()
  const lines = rows.map((r) => JSON.stringify({ at: r.ts, from: r.sender, role: r.role, channel: r.room, text: JSON.parse(r.payload).text }))
  // Giữ MỚI NHẤT dưới cap (đi từ cuối về) — slice-từ-trên của bản JSONL cũ chỉ
  // đúng khi tổng ≤ 2×cap; bỏ FIFO thì bus lớn vô hạn, phải cắt đủ. Đếm theo
  // size SERIALIZED (JSON.stringify thêm quote/escape) — đúng ngưỡng slot host.
  const sizes = lines.map((l) => Buffer.byteLength(JSON.stringify(l)) + 1)
  let total = 0
  let i = lines.length
  while (i > 0) {
    if (total + sizes[i - 1] > capBytes && i < lines.length) break // 1 tin > cap vẫn trả đúng 1 tin, không đói tail
    total += sizes[i - 1]
    i--
  }
  return lines.slice(i)
}

// Trang tin CŨ HƠN beforeAt của 1 room (infinite scroll) — mới nhất gần beforeAt
// trước, tối đa limit dòng, tăng dần at.
export function readOlderDb(db, channel, beforeAt, limit = 200) {
  return db.prepare(`SELECT room, sender, role, payload, ts FROM messages
    WHERE room = ? AND ts < ? ORDER BY ts DESC, id DESC LIMIT ?`)
    .all(String(channel || 'general'), Number(beforeAt) || 0, limit)
    .map((r) => JSON.stringify({ at: r.ts, from: r.sender, role: r.role, channel: r.room, text: JSON.parse(r.payload).text }))
    .reverse()
}

// rooms seam — entry đầy đủ sống trong DB: cột chuẩn hoá + meta cho phần còn lại.
function roomToRow(r) {
  const { id, worktree, status, feature, repo, createdAt, ...meta } = r || {}
  return { id, worktree: worktree ?? null, status: status ?? 'open', feature: feature ?? null,
    repo: repo ?? null, meta: JSON.stringify(meta), created_at: createdAt ?? Date.now() }
}

export function upsertRoomFull(db, r) {
  const row = roomToRow(r)
  db.prepare(`INSERT INTO rooms (id, worktree, status, feature, repo, meta, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET worktree=excluded.worktree, status=excluded.status,
      feature=excluded.feature, repo=excluded.repo, meta=excluded.meta`)
    .run(row.id, row.worktree, row.status, row.feature, row.repo, row.meta, row.created_at)
}

export function saveRoomsDb(db, rooms) {
  for (const [id, entry] of Object.entries(rooms || {})) {
    if (!entry || typeof entry !== 'object') continue
    upsertRoomFull(db, { ...entry, id })
  }
}

export function loadRoomsDb(db) {
  const out = {}
  for (const r of db.prepare('SELECT * FROM rooms').all()) {
    let meta = {}
    try { meta = JSON.parse(r.meta || '{}') } catch { /* meta hỏng → bỏ qua */ }
    out[r.id] = { ...meta,
      feature: r.feature ?? meta.feature ?? null, repo: r.repo ?? meta.repo ?? null,
      worktree: r.worktree ?? meta.worktree ?? null,
      status: r.status, createdAt: r.created_at }
  }
  return out
}

// workers seam — REG entry {name, room, provider, agent, worktree, task,
// run, dispatch, at, endedAt, ...meta}.
function workerToRow(pane, e) {
  const { name, room, provider, agent, worktree, task, run, dispatch, at, endedAt, ...meta } = e || {}
  return { pane, name, room, provider: provider ?? 'claude', agent: agent ?? null,
    worktree: worktree ?? null, task: task ?? null, run: run ?? null, dispatch: dispatch ?? null,
    hired_at: at ?? Date.now(), ended_at: endedAt ?? null, meta: JSON.stringify(meta) }
}

export function upsertWorkerFull(db, pane, e) {
  const row = workerToRow(pane, e)
  db.prepare(`INSERT INTO workers (pane, name, room, provider, agent, worktree, task, run, dispatch, hired_at, ended_at, meta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pane) DO UPDATE SET name=excluded.name, room=excluded.room, provider=excluded.provider,
      agent=excluded.agent, worktree=excluded.worktree, task=excluded.task, run=excluded.run,
      dispatch=excluded.dispatch, hired_at=excluded.hired_at, ended_at=excluded.ended_at, meta=excluded.meta`)
    .run(row.pane, row.name, row.room, row.provider, row.agent, row.worktree, row.task, row.run,
      row.dispatch, row.hired_at, row.ended_at, row.meta)
}

export function saveWorkersDb(db, reg, prune = false) {
  const seen = new Set()
  for (const [pane, e] of Object.entries(reg || {})) {
    if (!e || typeof e !== 'object' || !e.name) continue
    upsertWorkerFull(db, pane, e)
    seen.add(pane)
  }
  if (prune) {
    for (const row of db.prepare('SELECT pane FROM workers').all()) {
      if (!seen.has(row.pane)) deleteWorker(db, row.pane)
    }
  }
}

export function loadWorkersDb(db) {
  const out = {}
  for (const w of db.prepare('SELECT * FROM workers').all()) {
    let meta = {}
    try { meta = JSON.parse(w.meta || '{}') } catch { /* meta hỏng → bỏ qua */ }
    out[w.pane] = { ...meta, name: w.name, room: w.room, provider: w.provider,
      agent: w.agent ?? meta.agent, worktree: w.worktree ?? meta.worktree,
      task: w.task ?? meta.task, run: w.run ?? meta.run, dispatch: w.dispatch ?? meta.dispatch,
      at: w.hired_at, endedAt: w.ended_at ?? meta.endedAt }
  }
  return out
}

// Seam trả GIÁ TRỊ (không callback) — DB hỏng trả fallback; dùng chỗ đọc 1 dòng.
export function withTeamDbVal(fn, fallback) {
  try {
    const db = getTeamDb()
    if (!db) dbLogFail('withTeamDbVal:no-db', new Error('getTeamDb trả null — init fail thấy log initTeamDb FAIL'))
    else return fn(db)
  } catch (e) { dbLogFail('withTeamDbVal:fn', e) }
  return fallback
}
