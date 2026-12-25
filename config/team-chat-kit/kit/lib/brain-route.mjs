// (tk_99722942b8/V1 — Visible Execution Model) Brain routing: epic mới →
// spawn worker pane vào epic room qua team-orch worker-start. Inject session
// CHỈ còn cho quyết định (gate/escalation) — execution nhìn thấy được trong room.
// Pure builder + runner tách nhau: test inject runner fake, không spawn pane thật.
import { spawn, spawnSync } from 'node:child_process'
import { join } from 'node:path'

/** argv cho team-orch worker-start — mutation qua bin fence (contract mục c). */
export function workerStartArgs({ epicRoom, worktree, brief, agent = 'claude' }) {
  return [
    'worker-start',
    '--room', epicRoom,
    '--worktree', worktree,
    '--prompt', brief,
    '--agent', agent,
    '--background',
  ]
}

/** Bin team-orch: sibling bin/ của lib này (kit source + bản install cùng layout). */
function teamOrchBin(binPath) {
  if (binPath) {
    return binPath
  }
  return join(import.meta.dirname, '..', 'bin', 'team-orch')
}

/** Spawn worker pane vào epic room (nền qua --background, không chặn turn).
 *  Lỗi spawn → throw (caller log + tick sau thử lại). */
export async function spawnEpicWorker({ epicRoom, worktree, brief, agent = 'claude', binPath } = {}) {
  const argv = workerStartArgs({ epicRoom, worktree, brief, agent })
  const proc = spawn(teamOrchBin(binPath), argv, {
    stdio: 'ignore',
    detached: true,
  })
  proc.unref()
  return { argv }
}

// ── (tk_f451626066/V2) Captain-trực lifecycle — create → staff → work → done
// → cleanup, không ghost. Captain (Brain) theo dõi worker outcome qua tail
// room, route escalation, cleanup khi epic đóng. db inject = team-chat.db
// (DatabaseSync) — ĐỌC trực tiếp, mutation chỉ qua bin fence.

/** Tail room: phân loại outcome worker từ tin [DONE]/[BLOCKED] sau mốc ts.
 *  payload là JSON {"text": "..."} (contract mục payload) — parse lỗi bỏ tin. */
export function workerOutcomes(db, room, sinceMs) {
  const rows = db
    .prepare('SELECT sender, payload, ts FROM messages WHERE room = ? AND ts >= ? ORDER BY ts')
    .all(room, sinceMs)
  const out = []
  for (const r of rows) {
    let text = ''
    try {
      text = JSON.parse(r.payload).text || ''
    } catch {
      text = String(r.payload || '')
    }
    const kind = text.startsWith('[DONE]') ? 'done' : text.startsWith('[BLOCKED]') ? 'blocked' : null
    if (kind) {
      out.push({ sender: r.sender, kind, text, ts: r.ts })
    }
  }
  return out
}

/** Card escalation route Brain/portal — [ASK] nhãn ticket, liệt kê outcome.
 *  Captain post qua team-chat bin (mutation fence); portal nhận qua 3 kênh. */
export function escalationText({ room, ticketId, outcomes, captain = 'brain' }) {
  const lines = outcomes.map((o) => `- [${o.kind.toUpperCase()}] ${o.sender}: ${o.text}`)
  return (
    `[ASK] [TICKET:${ticketId}] captain ${captain} escalate từ room #${room} — ` +
    `worker cần quyết định (${outcomes.length} outcome):\n${lines.join('\n')}`
  )
}

/** argv team-orch cleanup --room — epic đóng: dọn worker + worktree + (nếu
 *  room không còn worker active) release captain seat — mutation qua bin fence. */
export function cleanupArgs({ worktree, room }) {
  const argv = ['cleanup', '--worktree', worktree]
  if (room) {
    argv.push('--room', room)
  }
  return argv
}

/** Chạy cleanup ĐỒNG BỘ (khác spawnEpicWorker nền) — captain cần kết quả trước
 *  khi kết luận không ghost. Lỗi bin → throw (caller escalate). */
export function runEpicCleanup({ worktree, room, binPath } = {}) {
  const argv = cleanupArgs({ worktree, room })
  const res = spawnSync(teamOrchBin(binPath), argv, { encoding: 'utf8' })
  if (res.status !== 0) {
    throw new Error(`team-orch cleanup lỗi (exit ${res.status}): ${(res.stderr || '').slice(-300)}`)
  }
  return { argv, stdout: res.stdout || '' }
}

/** Captain seat release — idempotent (đã ended → no-op). Trả true nếu release. */
export function releaseCaptainSeat(db, room) {
  const res = db
    .prepare(
      "UPDATE workers SET ended_at = ? WHERE name = 'captain' AND room = ? AND ended_at IS NULL"
    )
    .run(Date.now(), room)
  return Number(res.changes) > 0
}

/** Status ticket epic (team-chat.db tickets, room↔ticket cùng hậu tố). Epic
 *  đóng = status 'done'; room không map ticket → null (không tự cleanup mù). */
export function epicTicketStatus(db, room) {
  const row = db.prepare('SELECT status FROM tickets WHERE room = ? LIMIT 1').get(room)
  return row ? row.status : null
}
