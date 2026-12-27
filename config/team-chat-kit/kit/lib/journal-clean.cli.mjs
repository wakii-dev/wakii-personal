// journal-clean CLI — HOI-31: sweep journal room (auto-close item cũ + dedupe),
// ghi state cho team-context pack (≤14 ngày + đếm closed + sweep cuối).
// Thuần 1 room: team-journal-clean <room>
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { sweepJournal, packJournal } from './journal-clean.mjs'

const IDLE_MS = 48 * 3600_000

function dbPath() {
  const env = process.env.ORCA_APP_DATA
  const home = homedir()
  if (env) {return join(env, 'team-chat', 'team-chat.db')}
  if (process.platform === 'darwin') {return join(home, 'Library', 'Application Support', 'orca', 'team-chat', 'team-chat.db')}
  if (process.platform === 'win32') {
    const base = process.env.APPDATA || join(home, 'AppData', 'Roaming')
    return join(base, 'orca', 'team-chat', 'team-chat.db')
  }
  const xdg = process.env.XDG_CONFIG_HOME || join(home, '.config')
  return join(xdg, 'orca', 'team-chat', 'team-chat.db')
}

function chatDir() {
  return process.env.TEAM_CHAT_DIR || join(homedir(), '.claude', 'chat')
}

const room = process.argv[2]
if (!room) {
  console.error('usage: team-journal-clean <room>')
  process.exit(2)
}

// 1. Messages room (ts thật = tín hiệu tuổi item).
let msgs = []
try {
  const db = new DatabaseSync(dbPath()) // DB-only, chỉ SELECT
  // Tín hiệu tuổi item = tin CEO/owner (role='owner') — tin captain/worker/system
  // QUOTE lại nội dung item (ACK/báo cáo) → tự làm lastTs mới, item cũ không bao
  // giờ già (lỗi thật ngày 15/11: sweep đóng 4/102 vì 644 tin captain echo).
  for (const row of db.prepare("SELECT ts, payload FROM messages WHERE room = ? AND role = 'owner'").all(room)) {
    let text = ''
    try { text = JSON.parse(row.payload).text || '' } catch { text = '' }
    if (text) {msgs.push({ ts: Number(row.ts), text })}
  }
} catch (e) {
  console.error(`⚠ không đọc được team-chat.db (${e.message}) — sweep không có tín hiệu tin, chỉ dùng state firstSeen`)
}

// 2. Journal + state.
const chat = chatDir()
const journalPath = join(chat, 'notes', `${room}.md`)
const statePath = join(chat, 'notes', `.journal-clean.${room}.json`)
let lines
try {
  lines = readFileSync(journalPath, 'utf8').split('\n')
} catch {
  console.error(`LỖI: không đọc được journal ${journalPath}`)
  process.exit(1)
}
let state = {}
try { state = JSON.parse(readFileSync(statePath, 'utf8')) } catch { /* sweep đầu */ }

// 3. Sweep.
const now = Date.now()
const openItems = []
for (const l of lines) {
  const t = l.trim()
  if (t.startsWith('- [ ]')) {openItems.push({ raw: t, line: l })}
}
const before = openItems.length
const { closeLines } = sweepJournal({ items: openItems, msgs, now, state, idleMs: IDLE_MS })

// 4. Ghi lại journal — chỉ đổi đúng dòng bị đóng, giữ indent gốc.
const newClosed = []
const out = lines.map((l) => {
  const t = l.trim()
  const rep = closeLines.get(t)
  if (rep === undefined) {return l}
  newClosed.push(rep)
  const indent = l.slice(0, l.length - l.trimStart().length)
  return indent + rep
})
let fileChanged = newClosed.length > 0
if (fileChanged) {
  copyFileSync(journalPath, `${journalPath  }.bak`)
  writeFileSync(journalPath, out.join('\n'))
}

// 5. State mới: ages còn mở + __meta__ (sweep cuối; không có đóng mới thì giữ list cũ).
const remaining = []
for (const l of out) {
  const t = l.trim()
  if (t.startsWith('- [ ]')) {remaining.push({ raw: t })}
}
const { state: nextState } = sweepJournal({ items: remaining, msgs, now, state, idleMs: IDLE_MS })
const oldMeta = state.__meta__ || {}
state.__meta__ = {
  sweptAt: now,
  lastSweepClosed: newClosed.length ? newClosed : (oldMeta.lastSweepClosed || []),
}
writeFileSync(statePath, JSON.stringify({ ...nextState, __meta__: state.__meta__ }))

// 6. Summary đo được (pack view).
const closedCount = out.filter((l) => l.trim().startsWith('- [x]')).length
const pack = packJournal({ openLines: remaining.map((r) => r.raw), state: state.__meta__ ? { ...nextState, __meta__: state.__meta__ } : nextState, closedCount, now })
console.log(JSON.stringify({
  room, msgsRead: msgs.length,
  openBefore: before, autoClosed: newClosed.length, openAfter: remaining.length,
  packOpen: pack.packOpen.length, oldHidden: pack.oldOpenCount, closedCount,
  journal: journalPath, changed: fileChanged,
}, null, 0))
console.log('')
