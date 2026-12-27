// HOI-43 — Room briefing cho người mới: 1 tin onboarding ≤10 dòng, post ≤1 phút
// sau trigger. Trigger: worker mới hired vào room, hoặc tin "briefing" trong room.
// Render thuần từ DB (tickets/workers/messages/rooms) — KHÔNG secret: mọi dòng
// qua redact() trước khi ra tin. Bin CLI: kit/bin/team-briefing.mjs (thuần stdout).

// Checklist secret (DoD): PAT/token/JWT/AWS/Slack/private-key → [REDACTED].
const SECRET_RE = new RegExp([
  'ghp_[A-Za-z0-9]{20,}',
  'github_pat_[A-Za-z0-9_]{20,}',
  'sk-[A-Za-z0-9_-]{20,}',
  'AKIA[0-9A-Z]{16}',
  'xox[baprs]-[A-Za-z0-9-]{10,}',
  'eyJ[A-Za-z0-9_-]{20,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}',
  'Bearer\\s+\\S+',
  '-----BEGIN [A-Z ]*PRIVATE KEY-----',
].join('|'), 'g')

export function redact(text) {
  return String(text || '').replace(SECRET_RE, '[REDACTED]')
}

const clip = (s, n) => { s = String(s || ''); return s.length > n ? `${s.slice(0, n - 1)  }…` : s }

// Trigger: worker mới hired sau mốc lastTs, hoặc tin text(trim) === 'briefing'.
// Tin hệ thống ( Briefing card ) không khớp lệnh → không tự re-trigger.
export function briefingDue(db, room, lastTs) {
  const since = Number.isFinite(lastTs) && lastTs > 0 ? lastTs : 0
  const w = db.prepare(
    'SELECT 1 FROM workers WHERE room = ? AND ended_at IS NULL AND hired_at > ? LIMIT 1'
  ).get(room, since)
  if (w) {return true}
  const rows = db.prepare(
    'SELECT payload FROM messages WHERE room = ? AND ts > ? ORDER BY ts DESC LIMIT 50'
  ).all(room, since)
  for (const r of rows) {
    try {
      const t = String((JSON.parse(r.payload) || {}).text || '').trim().toLowerCase()
      if (t === 'briefing') {return true}
    } catch { /* payload hỏng → bỏ qua */ }
  }
  return false
}

// Gom dữ liệu briefing từ DB — trả shape thuần cho renderBriefing.
export function collectBriefing(db, room, nowMs = Date.now()) {
  const roomRow = db.prepare('SELECT feature FROM rooms WHERE id = ?').get(room)
  const active = db.prepare(`SELECT identifier, title, status, issue_url FROM tickets
    WHERE room = ? AND archived_at = 0 AND status IN ('queued','planning','building','review') ORDER BY created_at`).all(room)
  const workers = db.prepare(
    'SELECT name, task FROM workers WHERE room = ? AND ended_at IS NULL ORDER BY hired_at'
  ).all(room)
  const done = db.prepare(`SELECT identifier, pr_url FROM tickets
    WHERE room = ? AND archived_at = 0 AND status = 'done' ORDER BY updated_at DESC LIMIT 2`).all(room)
  const asks = db.prepare(
    "SELECT payload FROM messages WHERE room = ? AND ts >= ? AND payload LIKE '%[HỎI]%' ORDER BY ts DESC LIMIT 5"
  ).all(room, nowMs - 24 * 60 * 60_000)
  return {
    room,
    feature: (roomRow && roomRow.feature) || '',
    tickets: active.slice(0, 3).map((t) => ({ identifier: t.identifier, status: t.status, url: t.issue_url || '' })),
    extraTickets: Math.max(0, active.length - 3),
    workers: workers.slice(0, 4).map((w) => ({ name: w.name, lane: clip(w.task, 24) || 'idle' })),
    extraWorkers: Math.max(0, workers.length - 4),
    recentDone: done.map((t) => ({ identifier: t.identifier, pr: (String(t.pr_url || '').match(/pull\/(\d+)/) || [])[0] ? `#${  String(t.pr_url).match(/pull\/(\d+)/)[1]}` : '' })),
    openAsks: asks.length,
  }
}

const STATUS_ICON = { queued: '🎟', planning: '📋', building: '🔨', review: '👀' }

// Render card ≤10 dòng (đếm cả dòng rỗng — hiện tại 6 dòng tối đa).
export function renderBriefing(d) {
  const lines = [`🧭 Briefing #${d.room}${d.feature ? ` — ${  clip(d.feature, 30)}` : ''}`]
  if (d.tickets.length) {
    const list = d.tickets.map((t) => `${t.identifier} ${STATUS_ICON[t.status] || t.status}`).join(' · ')
    lines.push(`Đang làm: ${list}${d.extraTickets ? ` (+${d.extraTickets} nữa)` : ''}`)
  } else {
    lines.push('Đang làm: không có ticket active')
  }
  lines.push(d.workers.length
    ? `Đang trực: ${d.workers.map((w) => `${w.name} (${w.lane})`).join(', ')}${d.extraWorkers ? ` (+${d.extraWorkers})` : ''}`
    : 'Đang trực: không có worker')
  if (d.recentDone.length) {
    lines.push(`Quả vừa chốt: ${d.recentDone.map((t) => t.identifier + (t.pr ? ` PR ${  t.pr}` : '')).join(' · ')}`)
  }
  if (d.openAsks) {lines.push(`Chờ quyết: ${d.openAsks} câu [HỎI] trong 24h qua`)}
  const url = (d.tickets.find((t) => t.url) || {}).url
  if (url) {lines.push(`Linear: ${url}`)}
  return redact(lines.join('\n'))
}
