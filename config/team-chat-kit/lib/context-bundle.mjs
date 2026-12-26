// context-bundle — MASTER-ORG-SPEC v1.2 §9.2 (BỔ SUNG V1): 1 call đủ context
// worker startup pack. 5 khối: room / dag / checkpoint / lessons / docs.
// Thuần logic, KHÔNG import node:sqlite — db được mở ở bin (team-digest.mjs
// precedent) và truyền vào, docsRoot truyền vào. Đọc qua helpers team-db.mjs
// (fence layering — G3.4). Read-only tuyệt đối: chỉ db.prepare().all/get.
import { readdirSync, statSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { resolveDbPath } from './claude-root.mjs'

/** Routing multi-client (storage amend v1.2): team-chat-<client>.db cạnh
 * team-chat.db mặc định. clientId chỉ [A-Za-z0-9._-] — chặn path traversal.
 * Rỗng → defaultDbPath() (client mặc định). */
export function clientDbPath(clientId, env = process.env.ORCA_APP_DATA, platform = process.platform, home = undefined) {
  if (!clientId) {return resolveDbPath(env, platform, home)}
  if (!/^[A-Za-z0-9._-]+$/.test(clientId)) {
    throw new Error(`clientId sai định dạng (chỉ [A-Za-z0-9._-]): '${clientId}'`)
  }
  const dir = dirname(resolveDbPath(env, platform, home))
  return join(dir, `team-chat-${clientId}.db`)
}

const MSG_PAYLOAD_MAX = 240
const LESSON_SUMMARY_MAX = 200

function trim(s, max) {
  const t = String(s ?? '')
  return t.length > max ? `${t.slice(0, max - 1)  }…` : t
}

/** Khối room: row room + tin mới + workers đang ngồi room. */
export function roomBlock(db, room, { lastMessages = 10 } = {}) {
  let row = null
  try {
    row = db.prepare('SELECT id, worktree, status, feature, repo, created_at FROM rooms WHERE id = ?').get(room)
  } catch {
    // schema drift (db cũ/có lệ) — coi như room không đọc được
  }
  if (!row) {return { room, exists: false }}
  const messages = db.prepare(
    'SELECT sender, role, kind, payload, ts FROM messages WHERE room = ? ORDER BY ts DESC LIMIT ?'
  ).all(room, lastMessages).map((m) => ({
    sender: m.sender,
    role: m.role,
    kind: m.kind,
    payload: trim(m.payload, MSG_PAYLOAD_MAX),
    ts: m.ts,
  }))
  const workers = db.prepare(
    'SELECT name, pane, provider, task, dispatch, hired_at FROM workers WHERE room = ? ORDER BY hired_at'
  ).all(room)
  return { room, exists: true, worktree: row.worktree, status: row.status, feature: row.feature, repo: row.repo, workers, messages }
}

/** Khối dag: tickets active của room — (P3.1) bảng tickets đã DROP khỏi
 * team-chat.db (nguồn sự thật = portal DAG/orchestration.db); đọc trực tiếp
 * với guard — bảng thiếu → rỗng. */
export function dagBlock(db, room) {
  let tickets = []
  try {
    tickets = db.prepare(
      "SELECT identifier, status, priority, dispatch_id, updated_at FROM tickets "
      + "WHERE room = ? AND archived_at = 0 AND status IN "
      + "('queued','planning','building','review') ORDER BY created_at"
    ).all(room).map((t) => ({
      identifier: t.identifier ?? t.id,
      status: t.status,
      priority: t.priority ?? null,
      dispatch: t.dispatch_id ?? null,
      updatedAt: t.updated_at ?? null,
    }))
  } catch {
    // db fixture/cũ thiếu bảng tickets — dag rỗng, không chết bundle
  }
  const queuedUnclaimed = tickets.filter((t) => t.status === 'queued' && !t.dispatch).length
  return { tickets, queuedUnclaimed }
}

/** Khối checkpoint: gates pending của room — flag = có gate phải giải trước. */
export function checkpointBlock(db, room) {
  let gates = []
  try {
    gates = db.prepare(
      "SELECT id, kind, task, worktree, created_by, created_at FROM gates WHERE room = ? AND status = 'pending' ORDER BY created_at"
    ).all(room)
  } catch {
    // bảng gates chưa có (db cũ) — rỗng
  }
  return { pendingGates: gates, checkpointFlag: gates.length > 0 }
}

/** Khối lessons: org.brain — company_learning_entries outcome='lesson' mới
 * + events lesson.approved trong cửa sổ 30 ngày. Bảng cũ thiếu → rỗng. */
export function lessonsBlock(db, { limit = 5, nowMs = Date.now() } = {}) {
  let lessons = []
  let approvedRecent = 0
  try {
    lessons = db.prepare(
      "SELECT bot_id, topic, summary, evidence_ref, created_at FROM company_learning_entries WHERE outcome = 'lesson' ORDER BY created_at DESC LIMIT ?"
    ).all(limit).map((l) => ({
      bot: l.bot_id,
      topic: l.topic,
      summary: trim(l.summary, LESSON_SUMMARY_MAX),
      evidenceRef: l.evidence_ref,
      createdAt: l.created_at,
    }))
  } catch {
    // company_learning_entries chưa có (db trước migration company) — rỗng
  }
  try {
    approvedRecent = db.prepare(
      "SELECT COUNT(*) AS n FROM events WHERE kind = 'lesson.approved' AND ts >= ?"
    ).get(nowMs - 30 * 24 * 60 * 60_000).n
  } catch {
    // events thiếu — bỏ qua
  }
  return { lessons, approvedRecent30d: approvedRecent }
}

/** Khối docs: docsRoot (mặc định <cwd>/docs) — .md mới nhất + stale >30 ngày.
 * Không có dir → available:false (không fail — repo có thể chưa có docs). */
export function docsBlock(docsRoot, { nowMs = Date.now(), newest = 5, staleDays = 30 } = {}) {
  if (!docsRoot) {return { available: false }}
  const files = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (e.name.startsWith('.')) {continue}
      const p = join(dir, e.name)
      if (e.isDirectory()) {walk(p)}
      else if (e.name.endsWith('.md')) {files.push(p)}
    }
  }
  walk(docsRoot)
  if (files.length === 0) {return { available: false, root: docsRoot }}
  const cutoff = nowMs - staleDays * 24 * 60 * 60_000
  const withTs = files.map((f) => {
    const mtime = statSync(f).mtimeMs
    return { file: basename(f), mtime, stale: mtime < cutoff }
  })
  withTs.sort((a, b) => b.mtime - a.mtime)
  return {
    available: true,
    root: docsRoot,
    total: files.length,
    stale30d: withTs.filter((f) => f.stale).length,
    newest: withTs.slice(0, newest).map((f) => ({ file: f.file, mtime: f.mtime, stale: f.stale })),
  }
}

/** Bundle đủ 5 khối — 1 call cho worker startup. Thuần đọc. */
export function gatherBundle(db, { room, docsRoot, lastMessages = 10, nowMs = Date.now() } = {}) {
  if (!room) {throw new Error('context-bundle cần room (tên room hoặc để trống khi chỉ 1 room open)')}
  return {
    schema: 'context-bundle/1',
    generatedAt: nowMs,
    room: roomBlock(db, room, { lastMessages }),
    dag: dagBlock(db, room),
    checkpoint: checkpointBlock(db, room),
    lessons: lessonsBlock(db, { nowMs }),
    docs: docsBlock(docsRoot, { nowMs }),
  }
}
