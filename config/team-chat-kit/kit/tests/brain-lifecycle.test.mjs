// (tk_f451626066/V2) Captain-trực lifecycle helpers — workerOutcomes tail,
// escalation card, cleanup argv, captain seat release, epic ticket status.
// db thật (DatabaseSync db tạm) — cùng pattern portal-conformance.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import {
  cleanupArgs,
  epicTicketStatus,
  escalationText,
  releaseCaptainSeat,
  workerOutcomes,
} from '../lib/brain-route.mjs'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER)`)
  db.exec(`CREATE TABLE workers (pane TEXT PRIMARY KEY, name TEXT, room TEXT, provider TEXT, worktree TEXT, hired_at INTEGER, ended_at INTEGER, meta TEXT DEFAULT '{}')`)
  db.exec(`CREATE TABLE tickets (id TEXT PRIMARY KEY, room TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued')`)
  return db
}

test('workerOutcomes: phân loại [DONE]/[BLOCKED], bỏ tin thường + payload lỗi', () => {
  const db = makeDb()
  const ins = db.prepare('INSERT INTO messages (room, sender, payload, ts) VALUES (?,?,?,?)')
  ins.run('epic-x', 'w1', JSON.stringify({ text: '[DONE] xong slice' }), 100)
  ins.run('epic-x', 'w1', JSON.stringify({ text: '[BLOCKED] thiếu key' }), 110)
  ins.run('epic-x', 'w1', JSON.stringify({ text: 'tin thường' }), 120)
  ins.run('epic-x', 'w1', 'không phải json [DONE]', 130)
  ins.run('epic-x', 'w1', JSON.stringify({ text: '[DONE] trước mốc' }), 50)
  const out = workerOutcomes(db, 'epic-x', 90)
  assert.deepEqual(out.map((o) => o.kind), ['done', 'blocked'])
  assert.equal(out[1].sender, 'w1')
})

test('escalationText: card [ASK] nhãn ticket + room + outcome', () => {
  const t = escalationText({
    room: 'epic-y',
    ticketId: 'tk_z',
    outcomes: [{ sender: 'w', kind: 'blocked', text: 'chờ duyệt', ts: 1 }],
  })
  assert.ok(t.includes('[ASK] [TICKET:tk_z]'))
  assert.ok(t.includes('#epic-y'))
  assert.ok(t.includes('[BLOCKED]'))
})

test('cleanupArgs: có room → --room, không room → chỉ --worktree', () => {
  assert.deepEqual(cleanupArgs({ worktree: '/wt', room: 'epic-z' }),
    ['cleanup', '--worktree', '/wt', '--room', 'epic-z'])
  assert.deepEqual(cleanupArgs({ worktree: '/wt' }), ['cleanup', '--worktree', '/wt'])
})

test('releaseCaptainSeat: release đúng 1 lần, idempotent, không đụng room khác', () => {
  const db = makeDb()
  const w = db.prepare(
    "INSERT INTO workers (pane, name, room, provider, hired_at, ended_at) VALUES (?,?,?,?,?,NULL)")
  w.run('brain-captain', 'captain', 'epic-a', 'claude', 1)
  w.run('other-captain', 'captain', 'epic-b', 'claude', 1)
  assert.equal(releaseCaptainSeat(db, 'epic-a'), true)
  assert.equal(releaseCaptainSeat(db, 'epic-a'), false) // idempotent
  const left = db.prepare(
    "SELECT ended_at FROM workers WHERE name='captain' AND room='epic-b'").get()
  assert.equal(left.ended_at, null) // room khác nguyên vẹn
})

test('epicTicketStatus: done → cleanup; không map ticket → null (không cleanup mù)', () => {
  const db = makeDb()
  db.prepare('INSERT INTO tickets (id, room, status) VALUES (?,?,?)').run('tk_q', 'epic-q', 'done')
  assert.equal(epicTicketStatus(db, 'epic-q'), 'done')
  assert.equal(epicTicketStatus(db, 'epic-missing'), null)
})
