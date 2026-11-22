// HOI-59 HOST-SEAM — writer ghost row captain: supervisor LAYER 1 heal +
// LAYER 2 adopt gọi regPut → upsertWorkerFull (room flip + ended_at reset
// NULL, không guard). Fix: captain reg trong supervisor đi qua
// upsertCaptainRow (guardPaneRoomFlip + dọn row ma). Chạy:
// node --test tests/supervisor-guard-tests.mjs
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { upsertCaptainRow } from '../lib/team-db.mjs'

const SUPERVISOR = join(import.meta.dirname, '..', 'lib', 'supervisor.mjs')

const makeDb = () => {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE workers (pane TEXT PRIMARY KEY, name TEXT NOT NULL, room TEXT NOT NULL,
    provider TEXT DEFAULT 'claude', agent TEXT, worktree TEXT, task TEXT, run TEXT, dispatch TEXT,
    hired_at INTEGER, ended_at INTEGER, meta TEXT DEFAULT '{}')`)
  return db
}
const insertCaptain = (db, { pane, room, ended = null }) =>
  db.prepare("INSERT INTO workers (pane, name, room, hired_at, ended_at) VALUES (?, 'captain', ?, ?, ?)")
    .run(pane, room, Date.now() - 60_000, ended)

test('S1: pane captain LIVE room khác → upsertCaptainRow từ chối flip (seam chống ghost)', () => {
  const db = makeDb()
  insertCaptain(db, { pane: 'term_a', room: 'orca' })
  const r = upsertCaptainRow(db, 'term_a', 'wakii-site', '/wt/site', { nowMs: Date.now() })
  assert.equal(r.ok, false)
  assert.equal(r.currentRoom, 'orca')
  const row = db.prepare("SELECT room, ended_at FROM workers WHERE pane = 'term_a'").get()
  assert.equal(row.room, 'orca')
  assert.equal(row.ended_at, null)
})

test('S2: row captain ENDED cùng room → respawn hợp lệ (ended_at reset NULL)', () => {
  const db = makeDb()
  insertCaptain(db, { pane: 'term_b', room: 'wakii-site', ended: Date.now() - 60_000 })
  const r = upsertCaptainRow(db, 'term_b', 'wakii-site', '/wt/site', { nowMs: Date.now() })
  assert.equal(r.ok, true)
  const row = db.prepare("SELECT room, ended_at FROM workers WHERE pane = 'term_b'").get()
  assert.equal(row.room, 'wakii-site')
  assert.equal(row.ended_at, null)
})

test('S3: supervisor.mjs captain reg phải đi qua guard upsertCaptainRow (không regPut trần)', () => {
  const src = readFileSync(SUPERVISOR, 'utf8')
  assert.ok(src.includes('upsertCaptainRow'), 'supervisor phải import + dùng upsertCaptainRow cho captain reg')
  // 2 điểm captain reg (heal re-register + adopt) phải guard trước khi ghi
  const guarded = (src.match(/upsertCaptainRow/g) || []).length
  assert.ok(guarded >= 2, 'cả heal lẫn adopt đều qua guard (thấy ' + guarded + ')')
})
