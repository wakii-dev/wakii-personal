#!/usr/bin/env node
// HOI-78 — default room theo seat/registration, không đoán theo thời gian:
//   1. pane đăng ký room → send không --channel rơi đúng room seat
//   2. không pane, caller 'from' có lịch sử → room cuối caller đã nói
//   3. cả 2 miss → room open mới nhất không ma (hành vi cũ, fallback)
//   4. room ma '#' không bao giờ được chọn làm default
// Chạy: node kit/tests/hoi78-default-room.test.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'team-chat')
const root = mkdtempSync(join(tmpdir(), 'hoi78-'))
const appData = join(root, 'appdata'); mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
const at = Date.now()
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('#ghost','open',?)").run(at)
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('old','open',?)").run(at + 1)
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('oldroom','open',?)").run(at + 2)
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('seatroom','open',?)").run(at + 3)
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('newest','open',?)").run(at + 9) // open mới nhất (không ma)
db.prepare("INSERT INTO workers (pane, name, room, worktree, hired_at) VALUES ('term_seat','seater','seatroom','w',?)").run(at)
db.prepare("INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES ('oldroom','alice','worker','text',?,?)")
  .run(JSON.stringify({ text: 'tin cũ của alice' }), at)

const die = (m) => { console.error('FAIL: ' + m); process.exit(1) }
const roomOf = (needle, env) => {
  execFileSync(BIN, ['send', `msg-${needle}`, '--from', env.from || 'tester', ...(env.args || [])],
    // strip ORCA_TERMINAL_HANDLE ambient: bin resolve pane handle-first (HOI-58)
    // — handle của shell chạy test không có trong DB test → seat/history miss
    { env: { TEAM_CHAT_DEFAULT_ROOM: 'general', ...process.env, TEAM_CHAT_DEFAULT_ROOM: 'general', ORCA_TERMINAL_HANDLE: '', ORCA_APP_DATA: appData, HOME: root, ...env.env }, encoding: 'utf8', stdio: 'pipe' })
  const r = db.prepare("SELECT room FROM messages WHERE payload LIKE ? ORDER BY id DESC LIMIT 1").get(`%msg-${needle}%`)
  return r && r.room
}

// 1. seat: pane đăng ký seatroom → default = seatroom (dù 'newest' mới hơn;
// from phải khớp danh tính đăng ký — P0-2 identity lock)
if (roomOf('seat', { from: 'seater', env: { ORCA_AGENT_PANE: 'term_seat' } }) !== 'seatroom') die('case 1 seat room sai')
console.log('PASS 1: pane đăng ký → default room = room seat')

// 2. lịch sử caller: không pane, from alice từng nói oldroom → oldroom (dù newest hơn)
if (roomOf('alice', { from: 'alice' }) !== 'oldroom') die('case 2 caller history sai')
console.log('PASS 2: không pane → default room = room cuối caller đã nói')

// 3. cả 2 miss → newest open không ma
if (roomOf('anon', { from: 'nguoila' }) !== 'newest') die('case 3 fallback sai')
console.log('PASS 3: fallback = room open mới nhất (bỏ room ma)')

// 4. room ma không bao giờ được default
const ghost = db.prepare("SELECT room FROM messages WHERE payload LIKE '%msg-anon%'").get()
if (ghost && ghost.room === '#ghost') die('room ma thành default')
if (db.prepare("SELECT status FROM rooms WHERE id='#ghost'").get().status !== 'open') die('room ma bị đụng')
console.log('PASS 4: room ma không thành default, không bị đụng')
console.log('ALL PASS')
