#!/usr/bin/env node
// Cutover DB-only qua bin team-chat (CEO 10/11): send ghi CHỈ SQLite (không JSONL),
// fail-loud khi DB chưa init; read đọc DB (fallback JSONL legacy read-only khi
// DB chưa tồn tại — transition trước import).
// Chạy: node kit/tests/team-chat-db-only.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHAT = join(KIT, 'bin', 'team-chat')

function scenario() {
  const root = mkdtempSync(join(tmpdir(), 'tc-db-'))
  const chatDir = join(root, '.claude', 'chat')
  const appData = join(root, 'appdata')
  return {
    root, appData,
    busLog: join(chatDir, 'team-chat.jsonl'),
    dbPath: join(appData, 'team-chat', 'team-chat.db'),
    run(args, extraEnv = {}) {
      return spawnSync('bash', [CHAT, ...args], {
        encoding: 'utf8',
        env: { TEAM_CHAT_DEFAULT_ROOM: 'general', ...process.env, TEAM_CHAT_DEFAULT_ROOM: 'general', HOME: root, TEAM_CHAT_LOG: join(chatDir, 'team-chat.jsonl'), PYTHONUTF8: '1', TEAM_CHAT_MACHINE: '1', ORCA_APP_DATA: appData, ...extraEnv },
      })
    },
    send(text, extraEnv = {}) {
      return this.run(['send', text, '--from', 'tester', '--role', 'worker', '--channel', 'alpha'], extraEnv)
    },
  }
}

// initTeamDb qua lib — mô phỏng plugin start đã tạo schema trước khi bins gửi.
async function initDb(dbPath) {
  const { initTeamDb } = await import(join(KIT, '..', 'lib', 'team-db.mjs'))
  initTeamDb(dbPath)
}

// Room 'alpha' pre-create (send không tự tạo room nữa — task-1): room phải có
// worktree trước khi gửi, đúng luật lib ensureRoom.
async function seedRoom(scenario, id = 'alpha') {
  const db = new DatabaseSync(scenario.dbPath)
  db.prepare("INSERT INTO rooms (id, worktree, status, created_at) VALUES (?, ?, 'open', ?)").run(id, scenario.root, Date.now())
  db.close()
}

// ── 1) DB lành — send → CHỈ DB có hàng (JSONL không được tạo), read thấy tin ──
const s1 = scenario()
await initDb(s1.dbPath)
await seedRoom(s1)
const r1 = s1.send('xin chào db-only')
if (r1.status !== 0) { console.error('1) send exit ≠ 0: ' + r1.stderr); process.exit(1) }
if (existsSync(s1.busLog)) { console.error('1) JSONL không được ghi nữa nhưng tồn tại'); process.exit(1) }
const db1 = new DatabaseSync(s1.dbPath)
const rows1 = db1.prepare("SELECT m.payload, r.status room_status FROM messages m JOIN rooms r ON r.id = m.room WHERE m.room = 'alpha'").all()
if (rows1.length !== 1 || JSON.parse(rows1[0].payload).text !== 'xin chào db-only' || rows1[0].room_status !== 'open') {
  console.error('1) DB sai: ' + JSON.stringify(rows1)); process.exit(1)
}
db1.close()
const rd1 = s1.run(['read', '--last', '5', '--channel', 'alpha'], { ORCA_APP_DATA: s1.appData })
if (rd1.status !== 0 || !rd1.stdout.includes('xin chào db-only')) {
  console.error('1) read không thấy tin: ' + rd1.stdout + rd1.stderr); process.exit(1)
}

// ── 2) DB chưa init — send FAIL-LOUD (hết JSON fallback) ──
const s2 = scenario()
const r2 = s2.send('tin khi chưa init', { ORCA_APP_DATA: s2.appData })
if (r2.status === 0) { console.error('2) send phải fail-loud khi DB chưa init'); process.exit(1) }

// ── 3) DB chưa init — read in rỗng (hết fallback JSONL legacy), exit 0 ──
const s3 = scenario()
const chatDir = join(s3.root, '.claude', 'chat')
mkdirSync(chatDir, { recursive: true })
writeFileSync(s3.busLog, JSON.stringify({ at: Date.now(), from: 'old', role: 'worker', channel: 'alpha', text: 'legacy tin' }) + '\n')
const rd3 = s3.run(['read', '--last', '5', '--channel', 'alpha'])
if (rd3.status !== 0 || rd3.stdout.includes('legacy tin') || rd3.stdout.trim() !== '') {
  console.error('3) read phải in rỗng (không fallback JSONL): ' + rd3.stdout + rd3.stderr); process.exit(1)
}

// ── 4) event → bảng events với dedup qua event_id; meta_note (design) → rooms.meta ──
const s4 = scenario()
await initDb(s4.dbPath)
await seedRoom(s4)
const ev1 = s4.run(['event', 'worker.hired', '--repo', 'r1', '--task-id', 't1', '--actor', 'mason'])
if (ev1.status !== 0 || !ev1.stdout.includes('event worker.hired')) { console.error('4) event fail: ' + ev1.stderr); process.exit(1) }
const ev2 = s4.run(['event', 'worker.hired', '--repo', 'r1', '--task-id', 't1', '--actor', 'mason'])
if (ev2.status !== 0 || !ev2.stdout.includes('[dedup')) { console.error('4) event dedup fail: ' + ev2.stdout + ev2.stderr); process.exit(1) }
const db4 = new DatabaseSync(s4.dbPath)
if (db4.prepare("SELECT COUNT(*) c FROM events WHERE kind = 'worker.hired'").get().c !== 1) {
  console.error('4) dedup sai — events có >1 hàng'); process.exit(1)
}
db4.close()
const seed4 = s4.run(['send', 'khởi room', '--from', 'w1', '--channel', 'alpha'])
if (seed4.status !== 0) { console.error('4) seed send fail: ' + seed4.stderr); process.exit(1) }
const dsn4 = s4.run(['design', 'flow A', '--from', 'w1', '--channel', 'alpha'])
if (dsn4.status !== 0) { console.error('4) design fail: ' + dsn4.stderr); process.exit(1) }
const db4b = new DatabaseSync(s4.dbPath)
const meta4 = JSON.parse(db4b.prepare("SELECT meta FROM rooms WHERE id = 'alpha'").get().meta || '{}')
if (meta4.plan !== '[DESIGN] chờ Wakii duyệt') { console.error('4) meta_note không ghi rooms.meta: ' + JSON.stringify(meta4)); process.exit(1) }
db4b.close()

// ── 5) done → ledger end hàng (khi room đã có dispatch); path in đường DB ──
const s5 = scenario()
await initDb(s5.dbPath)
await seedRoom(s5)
const { spawnSync: spawn5 } = await import('node:child_process')
spawn5('python3', [join(KIT, 'lib', 'workers-reg.py'), 'put', 'term_w', 'name=w', 'room=alpha'],
  { encoding: 'utf8', env: { TEAM_CHAT_DEFAULT_ROOM: 'general', ...process.env, TEAM_CHAT_DEFAULT_ROOM: 'general', ORCA_APP_DATA: s5.appData } })
const db5 = new DatabaseSync(s5.dbPath)
db5.prepare("INSERT INTO ledger (room, pane, session, kind, payload, ts) VALUES ('alpha', 'term_w', '', 'dispatch', '{}', ?)").run(Date.now())
db5.close()
const dn5 = s5.run(['done', 'task_x', '--did', 'việc', '--test', 'test', '--evidence', 'log'], { ORCA_AGENT_PANE: 'term_w', ORCA_APP_DATA: s5.appData })
if (dn5.status !== 0) { console.error('5) done fail: ' + dn5.stderr); process.exit(1) }
const db5b = new DatabaseSync(s5.dbPath)
if (db5b.prepare("SELECT COUNT(*) c FROM ledger WHERE room = 'alpha' AND kind = 'end'").get().c !== 1) {
  console.error('5) done không ghi ledger end'); process.exit(1)
}
db5b.close()
const p5 = s5.run(['path'])
if (p5.status !== 0 || !p5.stdout.trim().endsWith('team-chat.db')) {
  console.error('5) path phải in đường DB: ' + p5.stdout); process.exit(1)
}

// ── 6) send vào room KHÔNG tồn tại → exit ≠ 0, KHÔNG tạo room floating ──
const s6 = scenario()
await initDb(s6.dbPath)
const r6 = s6.run(['send', 'tin vào room ma', '--from', 'portal', '--role', 'worker', '--channel', 'khong-ton-tai'])
if (r6.status === 0) { console.error('6) send vào room không tồn tại phải exit ≠ 0'); process.exit(1) }
const db6 = new DatabaseSync(s6.dbPath)
if (db6.prepare("SELECT COUNT(*) c FROM rooms WHERE id = 'khong-ton-tai'").get().c !== 0) {
  console.error('6) room không được tự tạo (floating room)'); process.exit(1)
}
db6.close()

// ── 7) room tồn tại trước (có worktree) → send vẫn OK ──
const s7 = scenario()
await initDb(s7.dbPath)
await seedRoom(s7)
const r7 = s7.send('tin vào room có thật')
if (r7.status !== 0) { console.error(`7) send vào room có thật phải exit 0: ${r7.stderr}`); process.exit(1) }
const db7b = new DatabaseSync(s7.dbPath)
const rows7 = db7b.prepare("SELECT payload FROM messages WHERE room = 'alpha'").all()
if (rows7.length !== 1 || JSON.parse(rows7[0].payload).text !== 'tin vào room có thật') {
  console.error(`7) tin không vào room: ${JSON.stringify(rows7)}`); process.exit(1)
}
db7b.close()

console.log('PASS team-chat-db-only: send CHỈ DB (không JSONL) + fail-loud khi chưa init + read DB (hết fallback JSONL) + event dedup DB + meta rooms.meta + done→ledger + path=DB + chối room floating (room phải tồn tại)')
