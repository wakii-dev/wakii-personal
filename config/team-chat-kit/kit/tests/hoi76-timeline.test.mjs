#!/usr/bin/env node
// HOI-76 — Ticket Timeline: mọi sự kiện vòng đời 1 ticket gom vào events
// (kind='ticket.timeline'), không post tin rời:
//   (a) migration v13: trigger trg_tickets_status_timeline — MỌI đổi status
//       (writer nào cũng vậy) tự ghi event; same-value không ghi
//   (b) bin sink + read: `team-chat timeline <id> <stage> --actor --note` /
//       `team-chat timeline <id>`
//   (c) bin claim ghi mốc 'claim' có actor
// Chạy: node kit/tests/hoi76-timeline.test.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'team-chat')
const root = mkdtempSync(join(tmpdir(), 'hoi76-'))
const appData = join(root, 'appdata'); mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
const env = { ...process.env, ORCA_APP_DATA: appData, HOME: root }
delete env.ORCA_AGENT_PANE; delete env.ORCA_AGENT_NAME

const die = (msg) => { console.error('FAIL: ' + msg); process.exit(1) }
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('troom', 'open', ?)").run(Date.now())
db.prepare("INSERT INTO tickets (id, room, issue_id, identifier, title, status, created_at, updated_at) VALUES (?, 'troom', 'i1', 'HOI-76', 'Timeline', 'queued', ?, ?)")
  .run('tk-1', Date.now(), Date.now())

const events = () => db.prepare("SELECT ts, payload FROM events WHERE kind = 'ticket.timeline' ORDER BY id ASC").all()

// (a) trigger: UPDATE status → event payload có ticket/stage/from
db.prepare("UPDATE tickets SET status = 'planning' WHERE id = 'tk-1'").run()
let ev = events()
if (ev.length !== 1) die('trigger phải ghi đúng 1 event, got ' + ev.length)
const p0 = JSON.parse(ev[0].payload)
if (p0.ticket !== 'HOI-76' || p0.stage !== 'planning' || p0.from !== 'queued') {
  die('payload sai: ' + ev[0].payload)
}
// same-value UPDATE → không thêm event
db.prepare("UPDATE tickets SET status = status, updated_at = updated_at WHERE id = 'tk-1'").run()
db.prepare("UPDATE tickets SET attempts = attempts + 1 WHERE id = 'tk-1'").run() // status không trong SET → không fire
if (events().length !== 1) die('same-value/cột khác không được fire trigger: ' + events().length)
console.log('PASS (a) trigger v13: mọi đổi status ghi event, no-op không ghi')

// (c) claim: ticket queued khác → claim ghi 'claim' + actor; trigger ghi 'planning'
db.prepare("INSERT INTO tickets (id, room, issue_id, identifier, title, status, created_at, updated_at) VALUES (?, 'troom', 'i2', 'HOI-77', 'Claim', 'queued', ?, ?)")
  .run('tk-2', Date.now(), Date.now())
const claimOut = execFileSync(BIN, ['claim', 'HOI-77'], { env, encoding: 'utf8' })
if (!claimOut.includes('CLAIMED HOI-77')) die('claim fail: ' + claimOut)
const ev77 = db.prepare("SELECT payload FROM events WHERE kind='ticket.timeline' AND json_extract(payload,'$.ticket')='HOI-77' ORDER BY id ASC").all()
const stages = ev77.map((r) => JSON.parse(r.payload).stage)
if (!stages.includes('claim')) die('claim phải ghi mốc claim: ' + JSON.stringify(stages))
if (!stages.includes('planning')) die('trigger phải ghi planning sau claim: ' + JSON.stringify(stages))
console.log('PASS (c) claim: mốc claim (actor) + planning (trigger)')

// (b) bin sink + read
execFileSync(BIN, ['timeline', 'HOI-77', 'handoff', '--actor', 'autonomy', '--note', '@forge nhiệm vụ'], { env, encoding: 'utf8' })
execFileSync(BIN, ['timeline', 'HOI-77', 'done-card', '--actor', 'forge', '--note', 'PR #212'], { env, encoding: 'utf8' })
const readOut = execFileSync(BIN, ['timeline', 'HOI-77'], { env, encoding: 'utf8' })
for (const needle of ['claim', 'planning', 'handoff', 'done-card', '@forge nhiệm vụ', 'PR #212']) {
  if (!readOut.includes(needle)) die(`read thiếu '${needle}': ${readOut}`)
}
const sink = db.prepare("SELECT room, payload FROM events WHERE kind='ticket.timeline' AND json_extract(payload,'$.stage')='handoff'").get()
if (!sink || sink.room !== 'troom') die('sink room sai: ' + JSON.stringify(sink))
// sink ticket không tồn tại → exit 3, không ghi rác
let badRc = 0
try { execFileSync(BIN, ['timeline', 'NOPE-1', 'claim'], { env, encoding: 'utf8', stdio: 'pipe' }) } catch (e) { badRc = e.status }
if (badRc !== 3) die('timeline ticket ảo phải exit 3, got ' + badRc)
console.log('PASS (b) bin sink + read: ghi/đọc đầy đủ, ticket ảo từ chối')
console.log('ALL PASS')
