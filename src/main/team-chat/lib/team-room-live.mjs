// Item 6 — room live snapshot: ghế (workers đang sống + ghế bot của room),
// vấn đề đang mở (ticket blocked/lỗi, gate pending) và events mới
// (ticket.timeline). Đọc thuần team-chat.db qua connection chính (WAL +
// busy_timeout sẵn) — không spawn CLI, không mở connection per poll (impact
// gate a); mọi query filter theo room ở main — renderer chỉ thấy room nó hỏi
// (gate b). Bản đồ room-live: seats + problems hiển thị strip đầu room, events
// chèn role:'system' qua message flow chuẩn (gate c).

function parseJson(raw) {
  try {
    return JSON.parse(String(raw ?? ''))
  } catch {
    return null
  }
}

/** Một row events → dòng hiển thị 1 biến có severity (blocker đỏ, warn vàng, info xám). */
export function mapLiveEvent(row) {
  const id = Number(row.id)
  const at = Number(row.ts || Date.now())
  const kind = String(row.kind || '')
  const payload = parseJson(row.payload)
  if (kind === 'ticket.timeline' && payload && typeof payload === 'object') {
    const ticket = String(payload.ticket ?? '')
    const stage = String(payload.stage ?? '')
    if (stage === 'handoff') {
      const actor = payload.actor ? `@${payload.actor}` : 'room'
      return { id, kind, at, severity: 'info', text: `${ticket}: ${actor} nhận việc` }
    }
    const severity = ['blocked', 'failed', 'error'].includes(stage) ? 'blocker' : 'info'
    const from = payload.from ? ` (từ ${payload.from})` : ''
    return { id, kind, at, severity, text: `${ticket}: → ${stage}${from}` }
  }
  return { id, kind, at, severity: 'info', text: kind }
}

/** Snapshot 1 room: seats (workers sống + ghế bot kv), problems, events mới từ sinceEventId. */
export function roomLiveSnapshot(db, room, { sinceEventId = 0, eventLimit = 30 } = {}) {
  const seats = []
  const seen = new Set()
  for (const w of db
    .prepare(
      'SELECT name, agent, provider, task, run, dispatch FROM workers WHERE room = ? AND ended_at IS NULL ORDER BY hired_at DESC'
    )
    .all(room)) {
    const name = String(w.name || '')
    const task = String(w.task || w.run || w.dispatch || '').trim()
    seats.push({
      name,
      agent: String(w.agent || w.provider || 'claude'),
      state: task ? 'working' : 'idle',
      task,
      botId: null
    })
    seen.add(name)
  }
  // Ghế bot của room (kv alias) chưa có worker sống → idle, không mất thành viên.
  for (const row of db
    .prepare('SELECT key, value FROM kv WHERE key LIKE ?')
    .all(`team.chat.botseat.${room}.%`)) {
    const seatId = String(row.key).replace(`team.chat.botseat.${room}.`, '')
    if (seen.has(seatId)) {
      continue
    }
    seats.push({ name: seatId, agent: 'bot', state: 'idle', task: '', botId: parseJson(row.value) })
  }
  const problems = []
  for (const t of db
    .prepare(
      "SELECT identifier, title, status, last_error, updated_at FROM tickets WHERE room = ? AND archived_at = 0 AND (status = 'blocked' OR (COALESCE(last_error, '') <> '' AND status NOT IN ('done', 'canceled')))"
    )
    .all(room)) {
    problems.push({
      kind: t.status === 'blocked' ? 'ticket-blocked' : 'ticket-error',
      title: `${t.identifier}${t.title ? ` ${t.title}` : ''}`.trim(),
      at: Number(t.updated_at || 0),
      severity: 'blocker'
    })
  }
  for (const g of db
    .prepare(
      "SELECT task, created_at FROM gates WHERE room = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 10"
    )
    .all(room)) {
    problems.push({
      kind: 'gate-pending',
      title: String(g.task || 'plan gate'),
      at: Number(g.created_at || 0),
      severity: 'blocker'
    })
  }
  const events = db
    .prepare(
      'SELECT id, kind, payload, ts FROM events WHERE room = ? AND id > ? ORDER BY id DESC LIMIT ?'
    )
    .all(room, Number(sinceEventId) || 0, Number(eventLimit) || 30)
    .map(mapLiveEvent)
    .toReversed()
  return { seats, problems, events }
}
