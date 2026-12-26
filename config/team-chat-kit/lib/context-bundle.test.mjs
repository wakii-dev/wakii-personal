// context-bundle tests — fixture 2 client db + docs dir (tmp), thuần đọc.
// initTeamDb qua lib/team-db.mjs (whitelist sqlite); test này chỉ đọc.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb, insertMessage } from './team-db.mjs'
import {
  gatherBundle, clientDbPath, docsBlock,
} from './context-bundle.mjs'

let tmp
const NOW = 1_800_000_000_000

function fixtureDb(path, { room } = {}) {
  const db = initTeamDb(path)
  db.prepare('INSERT INTO rooms (id, worktree, status, feature, repo, meta, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(room, '/wt/x', 'open', 'feat', 'wakii', '{}', NOW)
  insertMessage(db, { room, from: 'captain', role: 'captain', text: 'brief công việc ABC', at: NOW - 1000 })
  insertMessage(db, { room, from: 'worker-a', role: 'worker', text: 'đã nhận, đang làm', at: NOW - 500 })
  db.prepare('INSERT INTO workers (pane, name, room, provider, worktree, hired_at) VALUES (?,?,?,?,?,?)')
    .run('pane-a', 'worker-a', room, 'claude', '/wt/x', NOW - 900)
  db.prepare(`INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, dispatch_id, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(`id-${room}-1`, room, 'linear', `iss-${room}-1`, 'tk_fix_1', 'fix lỗi X', 'building', 'disp-1', NOW - 2000, NOW - 100)
  db.prepare(`INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, dispatch_id, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(`id-${room}-2`, room, 'linear', `iss-${room}-2`, 'tk_new_2', 'việc mới Y', 'queued', '', NOW - 1500, NOW - 1500)
  db.prepare(`INSERT INTO gates (id, kind, worktree, pane, task, room, status, plan, created_by, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(`pg-${room}`, 'plan', '/wt/x', 'pane-a', 'task-1', room, 'pending', 'plan A', 'worker-a', NOW - 100)
  db.prepare(`INSERT INTO company_learning_entries (learning_id, bot_id, correlation_id, topic, outcome, summary, evidence_ref, created_at)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(`l-${room}`, 'agentos', `c-${room}`, 'room hygiene', 'lesson', 'luôn truyền --channel', 'ev:9', NOW - 300)
  db.prepare('INSERT INTO events (kind, room, pane, payload, ts) VALUES (?,?,?,?,?)')
    .run('lesson.approved', room, 'pane-a', '{}', NOW - 400)
  return db
}

beforeAll(() => { tmp = mkdtempSync(join(tmpdir(), 'ctxb-')) })
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

describe('clientDbPath', () => {
  it('client rỗng → resolveDbPath (db mặc định)', () => {
    expect(clientDbPath('', '/tmp/appdata')).toBe(join('/tmp/appdata', 'team-chat', 'team-chat.db'))
  })
  it('client id → team-chat-<id>.db cạnh db mặc định', () => {
    expect(clientDbPath('acme', '/tmp/appdata')).toBe(join('/tmp/appdata', 'team-chat', 'team-chat-acme.db'))
  })
  it('clientId có dấu / hoặc .. → fail loud (path traversal)', () => {
    expect(() => clientDbPath('../etc', '/tmp/appdata')).toThrow()
    expect(() => clientDbPath('a/b', '/tmp/appdata')).toThrow()
  })
})

describe('docsBlock', () => {
  it('docsRoot thiếu → available:false, không fail', () => {
    expect(docsBlock(null).available).toBe(false)
    expect(docsBlock(join(tmp, 'không-tồn-tại')).available).toBe(false)
  })
  it('docs fixture: newest sort mtime, stale >30d đếm đúng', () => {
    const docs = join(tmp, 'docs')
    mkdirSync(docs, { recursive: true })
    writeFileSync(join(docs, 'fresh.md'), 'x')
    writeFileSync(join(docs, 'old.md'), 'y')
    const old = new Date(NOW - 40 * 24 * 60 * 60_000)
    utimesSync(join(docs, 'old.md'), old, old)
    const b = docsBlock(docs, { nowMs: NOW })
    expect(b.available).toBe(true)
    expect(b.total).toBe(2)
    expect(b.stale30d).toBe(1)
    expect(b.newest[0].file).toBe('fresh.md')
  })
})

describe('gatherBundle — 5 khối + per-client routing', () => {
  it('bundle đủ 5 khối, room đúng, checkpoint flag pending gate', () => {
    const db = fixtureDb(join(tmp, 'main.db'), { room: 'epic-abc' })
    const b = gatherBundle(db, { room: 'epic-abc', docsRoot: null, nowMs: NOW })
    expect(b.schema).toBe('context-bundle/1')
    expect(b.room.exists).toBe(true)
    expect(b.room.messages.length).toBe(2)
    expect(b.room.workers.map((w) => w.name)).toEqual(['worker-a'])
    expect(b.dag.tickets.map((t) => t.identifier).sort()).toEqual(['tk_fix_1', 'tk_new_2'])
    expect(b.dag.queuedUnclaimed).toBe(1)
    expect(b.checkpoint.checkpointFlag).toBe(true)
    expect(b.checkpoint.pendingGates[0].id).toBe('pg-epic-abc')
    expect(b.lessons.lessons[0].topic).toBe('room hygiene')
    expect(b.lessons.approvedRecent30d).toBe(1)
    expect(b.docs.available).toBe(false)
  })
  it('room lạ → room.exists:false, các khối rỗng không lỗi', () => {
    const db = fixtureDb(join(tmp, 'main2.db'), { room: 'epic-abc' })
    const b = gatherBundle(db, { room: 'room-khác', docsRoot: null, nowMs: NOW })
    expect(b.room.exists).toBe(false)
    expect(b.dag.tickets).toEqual([])
    expect(b.checkpoint.pendingGates).toEqual([])
    expect(b.checkpoint.checkpointFlag).toBe(false)
  })
  it('2 client db: bundle đúng per client — dữ liệu không lẫn', () => {
    const pA = clientDbPath('acme', tmp)
    const pB = clientDbPath('other', tmp)
    mkdirSync(dirname(pA), { recursive: true })
    fixtureDb(pA, { room: 'epic-acme' })
    fixtureDb(pB, { room: 'epic-other' })
    const dbA = new DatabaseSync(pA, { readOnly: true })
    const dbB = new DatabaseSync(pB, { readOnly: true })
    const bA = gatherBundle(dbA, { room: 'epic-acme', docsRoot: null, nowMs: NOW })
    const bB = gatherBundle(dbB, { room: 'epic-other', docsRoot: null, nowMs: NOW })
    expect(bA.room.room).toBe('epic-acme')
    expect(bB.room.room).toBe('epic-other')
    expect(bA.room.messages.length).toBe(2)
    expect(bB.room.messages.length).toBe(2)
    expect(bA.checkpoint.pendingGates[0].id).toBe('pg-epic-acme')
    expect(bB.checkpoint.pendingGates[0].id).toBe('pg-epic-other')
  })
  it('db cũ không có bảng company_learning_entries → lessons rỗng không chết', () => {
    const raw = new DatabaseSync(join(tmp, 'legacy.db'))
    raw.exec('CREATE TABLE rooms (id TEXT PRIMARY KEY, status TEXT)')
    raw.prepare('INSERT INTO rooms (id, status) VALUES (?,?)').run('r-legacy', 'open')
    const b = gatherBundle(raw, { room: 'r-legacy', docsRoot: null, nowMs: NOW })
    expect(b.lessons.lessons).toEqual([])
    expect(b.lessons.approvedRecent30d).toBe(0)
    expect(b.room.exists).toBe(false) // rooms schema khác — block rỗng an toàn
  })
})
