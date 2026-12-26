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
// MIGRATIONS tách file (max-lines 600 cho .mjs) — twin 1:1 với
// src/main/team-chat/lib/team-db-schema.mjs (byte-identical).
import { MIGRATIONS } from './team-db-schema.mjs'

// ── Plan-gate (HOI-56): gate row = nguồn sự thật duy nhất cho hook chặn ghi ──
// createPlanGate → pending · approvePlanGate → approved · latestGateForWorktree
// = câu query hook dùng (gate MỚI NHẤT theo worktree — approve gate cũ không
// mở lane sau khi worker post plan mới).
export function createPlanGate(db, { worktree, pane, task, room, plan, createdBy, nowMs = Date.now() }) {
  if (!worktree) {throw new Error('createPlanGate: worktree bắt buộc')}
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
  if (!TICKET_STATES.includes(from) || !TICKET_STATES.includes(to)) {return false}
  if (from === 'canceled') {return to === 'queued'} // reopen — đường thoát terminal duy nhất
  if (TERMINAL_STATES.includes(from)) {
    // HOI-57 seam 1: blocked → done duy nhất khi chứng cứ PR merged
    // (extra.dod.prMerged — pollPrStates nhánh blocked+merged truyền tự động).
    return from === 'blocked' && to === 'done' && !!(extra.dod && extra.dod.prMerged)
  }
  if (to === 'blocked' || to === 'canceled') {return true}
  if (from === 'building' && to === 'building') {return true} // retry, đếm attempt
  return FORWARD_EDGES.has(`${from  }>${  to}`)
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
    if (applied.has(m.version)) {continue}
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
  // (tk_d465e8149f / P2) bump user_version theo max migration — portal assert
  // F3 đọc PRAGMA này để phát hiện schema cũ (trước đây luôn 0 → assert skip).
  const latestVersion = MIGRATIONS.length
    ? Math.max(...MIGRATIONS.map((m) => m.version))
    : 0
  db.exec(`PRAGMA user_version = ${latestVersion}`)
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
  if (row && (row.room || 'general') !== String(newRoom)) {return { ok: false, currentRoom: row.room || 'general' }}
  return { ok: true, currentRoom: row ? (row.room || 'general') : null }
}

// Upsert row captain CÓ guard: pane live trực room khác → KHÔNG flip (trả
// {ok:false, currentRoom}); cùng room / chưa có row / row ended / stale quá
// 24h → upsert (respawn same pane xoá ended_at + refresh hired_at). Sau upsert
// dọn row ma: row captain live KHÁC của cùng pane (pane-key lệch) → end.
export function upsertCaptainRow(db, pane, room, worktree, { nowMs = Date.now() } = {}) {
  const g = guardPaneRoomFlip(db, pane, room, { nowMs })
  if (!g.ok) {return { ok: false, currentRoom: g.currentRoom }}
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
    .toReversed()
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
    try { dbLogger(`[team-db] ${  where  } FAIL db=${  defaultDbPath()  } — ${  msg}`) } catch { /* log best-effort */ }
  }
}

export function getTeamDb() {
  if (dbSingleton) {return dbSingleton}
  try {
    dbSingleton = initTeamDb()
    // Log path ĐÚNG FILE worker mở — đối chiếu rooms.DB 15 room của captain
    // với file worker resolve (nghi ORCA_APP_DATA dev app → file khác).
    if (dbLogger) { try { dbLogger(`[team-db] init OK db=${  defaultDbPath()}`) } catch { /* log best-effort */ } }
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
    if (!db) {dbLogFail('withTeamDb:no-db', new Error('getTeamDb trả null — init fail thấy log initTeamDb FAIL'))}
    else {fn(db)}
  } catch (e) { dbLogFail('withTeamDb:fn', e) }
}

// Room phải tồn tại trước message (FK ON). CEO 10/11: room PHẢI có worktree —
// KHÔNG tự tạo room floating; room chưa có trong DB → message bỏ qua (caller
// có room hợp lệ từ registry/DB mới gọi đến đây).
export function ensureRoom(db, id, worktree) {
  if (!worktree) {return}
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
  if (!q) {return []}
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${  c}`)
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
    if (!m || typeof m !== 'object') {continue}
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
    if (!e || typeof e !== 'object' || !e.name || !e.room) {continue}
    upsertWorker(db, { pane, name: e.name, room: e.room, provider: e.provider,
      agent: e.agent, worktree: e.worktree, task: e.task, run: e.run,
      dispatch: e.dispatch, hired_at: e.at || e.hired_at })
  }
  const jsonPanes = new Set(Object.keys(reg || {}))
  for (const row of db.prepare('SELECT pane FROM workers').all()) {
    if (!jsonPanes.has(row.pane)) {deleteWorker(db, row.pane)}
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
    if (total + sizes[i - 1] > capBytes && i < lines.length) {break} // 1 tin > cap vẫn trả đúng 1 tin, không đói tail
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
    .toReversed()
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
    if (!entry || typeof entry !== 'object') {continue}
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
    if (!e || typeof e !== 'object' || !e.name) {
      continue
    }
    upsertWorkerFull(db, pane, e)
    seen.add(pane)
  }
  if (prune) {
    for (const row of db.prepare('SELECT pane FROM workers').all()) {
      if (!seen.has(row.pane)) {
        deleteWorker(db, row.pane)
      }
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
    if (!db) {
      dbLogFail('withTeamDbVal:no-db', new Error('getTeamDb trả null — init fail thấy log initTeamDb FAIL'))
    } else {
      return fn(db)
    }
  } catch (e) { dbLogFail('withTeamDbVal:fn', e) }
  return fallback
}
