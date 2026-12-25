// (tk_6c251a8e0e/P0.3) structured payload — JSON wins, tag text backward compat.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(import.meta.dirname, '..')
const CHAT = join(KIT, 'bin', 'team-chat')

function scenario(name) {
  const root = mkdtempSync(join(tmpdir(), `p03-${name}-`))
  const chatDir = join(root, '.claude', 'chat')
  mkdirSync(chatDir, { recursive: true })
  const appData = join(root, 'appdata')
  mkdirSync(join(appData, 'team-chat'), { recursive: true })
  const dbPath = join(appData, 'team-chat', 'team-chat.db')
  const db = new DatabaseSync(dbPath)
  db.exec(`CREATE TABLE rooms (id TEXT PRIMARY KEY, worktree TEXT, status TEXT, created_at INTEGER)`)
  db.exec(`CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER)`)
  db.exec(`CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT, updated_at INTEGER)`)
  db.exec(`CREATE TABLE events (kind TEXT, room TEXT, pane TEXT, payload TEXT, event_id TEXT, ts INTEGER)`)
  db.exec(`CREATE TABLE workers (pane TEXT PRIMARY KEY, name TEXT, room TEXT, provider TEXT, agent TEXT, worktree TEXT, task TEXT, run TEXT, dispatch TEXT, hired_at INTEGER, ended_at INTEGER, meta TEXT)`)
  db.exec(`INSERT INTO rooms (id, worktree, status, created_at) VALUES ('alpha', '/wt/a', 'open', 1)`)
  db.close()
  const env = { ...process.env, HOME: root, TEAM_CHAT_LOG: join(chatDir, 'team-chat.jsonl'), PYTHONUTF8: '1', TEAM_CHAT_MACHINE: '1', ORCA_APP_DATA: appData }
  return {
    dbPath,
    home: root,
    appData,
    send(args, extraEnv = {}) {
      return spawnSync('bash', [CHAT, 'send', ...args],
        { encoding: 'utf8', env: { ...env, ...extraEnv } })
    },
    openItems(channel) {
      return spawnSync('bash', [CHAT, 'open-items', '--channel', channel],
        { encoding: 'utf8', env: { ...env, ORCA_BIN: 'false' } })
    },
    rows() {
      const db = new DatabaseSync(dbPath)
      return db.prepare('SELECT room, sender, kind, payload FROM messages ORDER BY ts').all()
    },
  }
}

test('send --payload structured → kind + fields đầy đủ trong payload', () => {
  const s = scenario('structured')
  s.send(['câu hỏi quyết', '--from', 'brain', '--role', 'captain', '--channel', 'alpha',
          '--payload', JSON.stringify({ text: 'câu hỏi quyết', kind: 'ASK', ticket: 'tk_x', options: ['A', 'B'] })])
  const rows = s.rows()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'ASK')
  const payload = JSON.parse(rows[0].payload)
  assert.equal(payload.kind, 'ASK')
  assert.equal(payload.ticket, 'tk_x')
  assert.deepEqual(payload.options, ['A', 'B'])
  assert.equal(payload.text, 'câu hỏi quyết')
})

test('send tag text cũ không payload → kind = tag, backward compat', () => {
  const s = scenario('legacy')
  s.send(['[DONE] việc xong rồi', '--from', 'worker', '--role', 'worker', '--channel', 'alpha'])
  const rows = s.rows()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'DONE')
  const payload = JSON.parse(rows[0].payload)
  assert.equal(payload.text, '[DONE] việc xong rồi')
})

test('payload JSON wins khi cả tag text + payload cùng tồn tại', () => {
  const s = scenario('wins')
  s.send(['[DONE] text tag', '--from', 'brain', '--role', 'captain', '--channel', 'alpha',
          '--payload', JSON.stringify({ text: '[DONE] text tag', kind: 'ASK', ticket: 'tk_y' })])
  const rows = s.rows()
  assert.equal(rows[0].kind, 'ASK')
})

// (tk_b515ace65e/V3) worker protocol — worker identity trong card + round-trip
test('worker đăng ký gửi tag text → payload auto-stamp worker name', () => {
  const s = scenario('worker-auto')
  const db = new DatabaseSync(s.dbPath)
  db.prepare(`INSERT INTO workers (pane, name, room, provider, hired_at, ended_at) VALUES (?,?,?,?,?,NULL)`)
    .run('term_w1', 'w-worker', 'alpha', 'claude', 1)
  db.close()
  s.send(['[ASK] cần key truy cập', '--from', 'w-worker', '--role', 'worker', '--channel', 'alpha'],
         { ORCA_AGENT_PANE: 'term_w1' })
  const rows = s.rows()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].kind, 'ASK')
  const payload = JSON.parse(rows[0].payload)
  assert.equal(payload.worker, 'w-worker')
  assert.equal(payload.text, '[ASK] cần key truy cập')
})

test('worker --payload explicit worker wins + ticket giữ nguyên round-trip', () => {
  const s = scenario('worker-explicit')
  const db = new DatabaseSync(s.dbPath)
  db.prepare(`INSERT INTO workers (pane, name, room, provider, hired_at, ended_at) VALUES (?,?,?,?,?,NULL)`)
    .run('term_w2', 'w-other', 'alpha', 'claude', 1)
  db.close()
  s.send(['câu hỏi', '--from', 'w-worker', '--role', 'worker', '--channel', 'alpha',
          '--payload', JSON.stringify({ kind: 'ASK', ticket: 'tk_v3', worker: 'w-explicit', options: ['A'] })],
         { ORCA_AGENT_PANE: 'term_w2' })
  const payload = JSON.parse(s.rows()[0].payload)
  assert.equal(payload.worker, 'w-explicit') // explicit wins
  assert.equal(payload.ticket, 'tk_v3')
  assert.deepEqual(payload.options, ['A'])
})

test('captain/owner gửi tag text → KHÔNG auto-stamp worker', () => {
  const s = scenario('captain-no-stamp')
  s.send(['[DONE] xong', '--from', 'brain', '--role', 'captain', '--channel', 'alpha'])
  const payload = JSON.parse(s.rows()[0].payload)
  assert.equal(payload.worker, undefined)
})

test('open-items: chip [ASK] structured của worker hiện worker + ticket', () => {
  const s = scenario('open-items')
  const db = new DatabaseSync(s.dbPath)
  db.prepare(`INSERT INTO workers (pane, name, room, provider, hired_at, ended_at) VALUES (?,?,?,?,?,NULL)`)
    .run('term_w3', 'w-worker', 'alpha', 'claude', 1)
  db.close()
  s.send(['chờ duyệt gate', '--from', 'w-worker', '--role', 'worker', '--channel', 'alpha',
          '--payload', JSON.stringify({ kind: 'ASK', ticket: 'tk_v3', worker: 'w-worker' }),
          { env: { ORCA_AGENT_PANE: 'term_w3', ORCA_BIN: 'false' } }])
  // tin captain sau đó để chip KHÔNG hiện? — không: chip hiện khi chưa có trả lời
  const out = spawnSync('bash', [CHAT, 'open-items', '--channel', 'alpha'], {
    encoding: 'utf8',
    env: { ...process.env, HOME: s.home, ORCA_APP_DATA: s.appData, ORCA_BIN: 'false' },
  })
  assert.match(out.stdout, /HỎI từ w-worker \(tk_v3\)/)
})
