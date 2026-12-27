/* oxlint-disable no-control-regex -- ANSI escape sequences are the protocol being parsed */
// idle-stale — phát hiện worker IDLE tại prompt (CEO duyệt 14/11).
// Nguồn duy nhất cho mục idle-stale của cleanup-workers (REPORT-only — captain
// quyết respawn). Input dispatch lines đúng format `orca orchestration worker-list`:
//   dispatchId=ctx_x taskId=t state=ready outcome=in_progress liveness=live terminal=term_y …
// CLI (dùng trong team-orch cleanup-workers):
//   printf '%s\n' "$LIST_RAW" | node idle-stale.mjs --db <team-chat.db> --orca <bin> [--dry-run]
// In 1 dòng JSON/line cho mỗi mục idle-stale: {"dispatchId":…,"name":…,"terminal":…,"reason":…}
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export const IDLE_REASON = 'idle-stale (agent idle tại prompt, không làm việc)'
const WINDOW_MS = 600_000  // guard tin room gần: 10 phút
const ANSI_RE = /\u001b\[[0-9;?]*[A-Za-z]|\u001b\][^\u0007]*\u0007/g

// Buffer KẾT THÚC bằng prompt trống: trong 5 dòng không-rỗng cuối có dòng chỉ
// còn dấu nhắc (❯ / ⏵⏵) — thật sự idle. Prompt có lệnh gõ / đang chạy tool → không idle.
export function isIdlePromptTail(tailText) {
  if (typeof tailText !== 'string' || tailText.trim() === '') {return false}
  const lines = tailText.replace(ANSI_RE, '').split('\n').map((l) => l.trim()).filter((l) => l !== '')
  return lines.slice(-5).some((l) => /^[❯⏵]{1,2}$/.test(l))
}

const parseDispatchLine = (raw) => {
  const kv = {}
  for (const tok of raw.split(/\s+/)) {
    const i = tok.indexOf('=')
    if (i > 0) {kv[tok.slice(0, i)] = tok.slice(i + 1)}
  }
  return kv
}
const paneMatch = (a, b) => a === b || a.startsWith(b) || b.startsWith(a)

// Lọc candidate idle-stale từ dispatch lines + bằng chứng buffer.
// opts: dispatchLines[], tails {terminal: text}, captainPanes[], names {terminal: name},
//       recentSenders {sender: lastTsMs}, nowMs
export function detectIdleStale({ dispatchLines = [], tails = {}, captainPanes = [],
  names = {}, recentSenders = {}, nowMs = Date.now() } = {}) {
  const out = []
  for (const raw of dispatchLines) {
    if (!raw || !raw.startsWith('dispatchId=')) {continue}
    const kv = parseDispatchLine(raw)
    if (['succeeded', 'failed', 'abandoned'].includes(kv.state)) {continue}
    if (kv.state !== 'ready' && kv.outcome !== 'in_progress') {continue}
    const t = kv.terminal || ''
    if (!t) {continue}
    if (captainPanes.some((c) => paneMatch(c, t))) {continue}
    const tail = tails[t]
    if (tail === undefined || !isIdlePromptTail(tail)) {continue}
    // guard liveness=live: worker CÙNG TÊN còn tin room gần (<10 phút) = đang làm → không liệt kê
    const name = names[t] || ''
    if (kv.liveness === 'live' && name && recentSenders[name] && nowMs - recentSenders[name] < WINDOW_MS) {continue}
    out.push({ dispatchId: kv.dispatchId, taskId: kv.taskId || '', terminal: t, name,
      liveness: kv.liveness || '', reason: IDLE_REASON })
  }
  return out
}

// ── CLI cho cleanup-workers: DB (captain panes, tên, tin gần) + orca (tails) ──
const main = async () => {
  const argv = process.argv.slice(2)
  const flag = (k) => { const i = argv.indexOf(k); return i !== -1 ? argv[i + 1] : '' }
  const dbPath = flag('--db')
  const orca = flag('--orca') || 'orca'
  const dry = argv.includes('--dry-run')
  const dispatchLines = readFileSync(0, 'utf8').split('\n').filter((l) => l.startsWith('dispatchId='))
  const now = Date.now()
  let captainPanes = []
  let names = {}
  let recentSenders = {}
  if (dbPath) {
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(dbPath, { readOnly: true })
    captainPanes = db.prepare("SELECT pane FROM workers WHERE name = 'captain' AND pane LIKE 'term_%'").all().map((r) => r.pane)
    for (const r of db.prepare("SELECT pane, name FROM workers WHERE pane LIKE 'term_%' AND name <> 'captain'").all()) {names[r.pane] = r.name}
    for (const r of db.prepare('SELECT sender, MAX(ts) AS ts FROM messages WHERE ts >= ? GROUP BY sender').all(now - WINDOW_MS)) {recentSenders[r.sender] = r.ts}
  }
  // tails: gọi orca terminal read cho mỗi candidate có terminal (set — không đọc trùng)
  const want = new Set(dispatchLines.map((l) => parseDispatchLine(l).terminal).filter(Boolean))
  const tails = {}
  for (const t of want) {
    const r = spawnSync(orca, ['terminal', 'read', '--terminal', t, '--limit', '40'],
      { encoding: 'utf8', timeout: 20_000 })
    if (r.status === 0 && typeof r.stdout === 'string') {tails[t] = r.stdout}
  }
  const hits = detectIdleStale({ dispatchLines, tails, captainPanes, names, recentSenders, nowMs: now })
  const prefix = dry ? '[dry-run] ' : ''
  for (const h of hits) {
    console.log(`${prefix}idle-stale: ${h.name || '?'} (${h.dispatchId}) @ ${h.terminal} — ${h.reason} [REPORT-only — captain quyết respawn]`)
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((e) => { console.error(`idle-stale: ${  e?.message || e}`); process.exit(1) })
}
