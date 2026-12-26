#!/usr/bin/env node
// team-digest — HOI-28: gom MỐC hoạt động team trong cửa sổ thời gian thành 1 tin duy nhất,
// chống spam tin rời. Thuần print stdout — KHÔNG tự gửi (captain/cron gọi rồi gửi).
// Mốc: ticket transition (🎟 / building→done), DONE có PR, merge PR, ⚠️ watchdog/spawn fail.
// Tin chat thường bị bỏ. Tóm tắt chỉ dùng token trích (ticket/PR/sender) — KHÔNG trích
// nguyên văn tin gốc (luật HOI-29).
// Cửa sổ: --since <ISO|phút-số>, mặc định = lần digest cuối (kv `digest:<room>:last`),
// không có lần nào → 60 phút. Sau render ghi kv = mốc kết thúc (chạy lại không lặp mốc).
// DB path derive từ ORCA_APP_DATA (resolveDbPath của lib) — CẤM hardcode.
//
// Dùng: team-digest --room <room> [--since <ISO|phút>]
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { resolveDbPath } from '../../lib/claude-root.mjs'

const KV_PREFIX = 'digest:'
const KV_SUFFIX = ':last'
const DEFAULT_WINDOW_MIN = 60
const MAX_MILESTONES = 11 // header + 11 mốc = ≤ 12 dòng

export function parseSince(val, nowMs) {
  if (val === undefined || val === null || val === '') {return null}
  if (/^\d+$/.test(String(val))) {return nowMs - Number(val) * 60000}
  const t = new Date(String(val)).getTime()
  return Number.isFinite(t) ? t : null
}

// Mốc loại gì — trả category hoặc null. Ưu tiên: fail > merge > done-pr > transition.
export function categorize(text) {
  const t = String(text || '')
  if (t.startsWith('⚠️') || /watchdog|spawn\s+fail|STALLED/i.test(t)) {return 'fail'}
  if (/merge(d)?\s+(pull request\s+)?#\d+/i.test(t) || /PR\s+#\d+\s+merged/i.test(t)) {return 'merge'}
  if (/^DONE\b/.test(t) && /#\d+/.test(t)) {return 'done-pr'}
  if (/🎟/.test(t) || /(building|planning|queued|pr_open)\s*[→>-]+\s*(done|review|pr_open)/i.test(t)) {return 'transition'}
  return null
}

const LABEL = { fail: '⚠️ fail/STALLED', merge: 'merge PR', 'done-pr': 'DONE', transition: '🎟 ticket' }

// Tóm tắt 1 dòng chỉ từ token trích — không mang text gốc (HOI-29).
export function summarize(text) {
  const cat = categorize(text)
  if (!cat) {return null}
  const ticket = (String(text).match(/\b[A-Z]{2,6}-\d+\b/) || [])[0] || ''
  const pr = (String(text).match(/#\d+/) || [])[0] || ''
  let line = LABEL[cat]
  if (cat === 'merge' && pr) {line = `merge PR ${pr}`}
  else if (cat === 'done-pr') {line = `DONE${ticket ? ` ${ticket}` : ''}${pr ? ` PR ${pr}` : ''}`}
  else if (cat === 'transition') {line = `🎟 ticket${ticket ? ' ' + `${ticket}` : ''} → chuyển trạng thái`}
  else {line = `⚠️ watchdog/spawn fail${ticket ? ` ${ticket}` : ''}`}
  return { cat, line }
}

export function pickMilestones(rows, sinceMs, untilMs) {
  const out = []
  for (const { sender, payload, ts } of rows) {
    if (ts < sinceMs || ts > untilMs) {continue}
    let text = ''
    try { text = (JSON.parse(payload) || {}).text || '' } catch { continue }
    const s = summarize(text)
    if (!s) {continue}
    out.push({ ts, sender, ...s })
    if (out.length >= MAX_MILESTONES) {break}
  }
  return out
}

const hm = (ts) => {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function renderDigest(room, milestones, sinceMs, untilMs) {
  const header = `📋 Digest #${room} · ${hm(sinceMs)}–${hm(untilMs)}`
  if (!milestones.length) {return `${header} · không có mốc`}
  return [`${header} · ${milestones.length} mốc`,
    ...milestones.map((m) => `${hm(m.ts)} ${m.sender} ${m.line}`)].join('\n')
}

export function getLastDigestTs(db, room) {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(`${KV_PREFIX}${room}${KV_SUFFIX}`)
  if (!row) {return null}
  const n = Number(row.value)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function setLastDigestTs(db, room, ts) {
  db.prepare(
    `INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(`${KV_PREFIX}${room}${KV_SUFFIX}`, String(ts), ts)
}

function main(argv) {
  let room = ''
  let sinceArg
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--room') {room = argv[++i]}
    else if (argv[i] === '--since') {sinceArg = argv[++i]}
    else { console.error(`team-digest: flag lạ '${argv[i]}' — dùng --room <r> [--since <ISO|phút>]`); process.exit(2) }
  }
  if (!room) { console.error('team-digest: thiếu --room <room>'); process.exit(2) }

  const untilMs = Date.now()
  const db = new DatabaseSync(resolveDbPath())
  db.exec('PRAGMA busy_timeout=5000')
  const sinceMs = parseSince(sinceArg, untilMs)
    ?? getLastDigestTs(db, room)
    ?? untilMs - DEFAULT_WINDOW_MIN * 60000

  const rows = db.prepare(
    'SELECT sender, payload, ts FROM messages WHERE room = ? AND ts >= ? AND ts <= ? ORDER BY ts ASC'
  ).all(room, sinceMs, untilMs)
  console.log(renderDigest(room, pickMilestones(rows, sinceMs, untilMs), sinceMs, untilMs))
  setLastDigestTs(db, room, untilMs)
  db.close()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {main(process.argv.slice(2))}
