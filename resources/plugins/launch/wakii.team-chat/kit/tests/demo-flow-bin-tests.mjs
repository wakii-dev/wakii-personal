// HOI-49 — bin team-chat demo end-to-end (TDD — viết TRƯỚC khi wire subcommand).
// Chạy: node resources/plugins/launch/wakii.team-chat/kit/tests/demo-flow-bin-tests.mjs
// Case: (1) demo thường → exit 0 + row messages nhãn 🧪 DEMO FLOW:;
//       (2) text rỗng → exit ≠ 0 + không ghi row; (3) text >200 → cắt còn 200.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = dirname(fileURLToPath(import.meta.url))
const BIN = join(HERE, '..', 'bin', 'team-chat')
const ROOM = 'demo-bin-room'

function scenario() {
  const root = mkdtempSync(join(tmpdir(), 'demo-bin-'))
  const appData = join(root, 'appdata')
  mkdirSync(join(appData, 'team-chat'), { recursive: true })
  const dbPath = join(appData, 'team-chat', 'team-chat.db')
  const db = new DatabaseSync(dbPath)
  db.exec(`CREATE TABLE rooms (id TEXT PRIMARY KEY, status TEXT, feature TEXT, meta TEXT, created_at INTEGER)`)
  db.exec(`CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER)`)
  db.close()
  // ORCA_AGENT_PANE rỗng → bin không khóa danh tính theo pane.
  const env = { ...process.env, ORCA_APP_DATA: appData }
  delete env.ORCA_AGENT_PANE
  return { root, dbPath, env }
}

const rows = (dbPath) =>
  new DatabaseSync(dbPath).prepare(`SELECT sender, role, kind, payload FROM messages WHERE room = ?`).all(ROOM)

test('demo thường → exit 0, ghi 1 tin 🧪 DEMO FLOW: role worker', () => {
  const s = scenario()
  try {
    const r = spawnSync('bash', [BIN, 'demo', 'chào demo', '--channel', ROOM], { env: s.env, encoding: 'utf8' })
    assert.equal(r.status, 0, `stderr: ${r.stderr}`)
    const all = rows(s.dbPath)
    assert.equal(all.length, 1, 'đúng 1 row')
    const text = JSON.parse(all[0].payload).text
    assert.ok(text.startsWith('🧪 DEMO FLOW: chào demo'), `text: ${text}`)
    assert.equal(all[0].role, 'worker')
    assert.equal(all[0].kind, 'text')
  } finally { rmSync(s.root, { recursive: true, force: true }) }
})

test('demo text rỗng → exit ≠ 0 + stderr, KHÔNG ghi row', () => {
  const s = scenario()
  try {
    const r = spawnSync('bash', [BIN, 'demo', '', '--channel', ROOM], { env: s.env, encoding: 'utf8' })
    assert.notEqual(r.status, 0, 'phải fail-loud')
    assert.ok(r.stderr.includes('demo'), `stderr: ${r.stderr}`)
    assert.equal(rows(s.dbPath).length, 0, 'không ghi DB')
  } finally { rmSync(s.root, { recursive: true, force: true }) }
})

test('demo text >200 ký tự → cắt còn 200 sau nhãn', () => {
  const s = scenario()
  try {
    const r = spawnSync('bash', [BIN, 'demo', 'x'.repeat(250), '--channel', ROOM], { env: s.env, encoding: 'utf8' })
    assert.equal(r.status, 0, `stderr: ${r.stderr}`)
    const text = JSON.parse(rows(s.dbPath)[0].payload).text
    assert.equal(text.length, '🧪 DEMO FLOW: '.length + 200)
  } finally { rmSync(s.root, { recursive: true, force: true }) }
})
