// HOI-31 — CLI team-journal-clean end-to-end: DB thật (node:sqlite) + journal tạm.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI = join(HERE, '..', 'lib', 'journal-clean.cli.mjs')

const H = 3600_000
const NOW = Date.now()

function scenario() {
  const root = mkdtempSync(join(tmpdir(), 'jc-cli-'))
  const appData = join(root, 'appdata')
  const chat = join(root, 'chat')
  const dbDir = join(appData, 'team-chat')
  const notesDir = join(chat, 'notes')
  mkdirSync(dbDir, { recursive: true })
  mkdirSync(notesDir, { recursive: true })
  const db = new DatabaseSync(join(dbDir, 'team-chat.db'))
  db.exec(`CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, sender TEXT, role TEXT, kind TEXT, payload TEXT, ts INTEGER)`)
  const ins = db.prepare(`INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, 'text', ?, ?)`)
  const M = (text, ts, role = 'owner') => ins.run('alpha', role === 'owner' ? 'CEO' : role, role, JSON.stringify({ text }), ts)
  M('smith grid-seat đang chạy trong room', NOW - 1 * H)
  M('việc cũ lãng quên khởi động từ tuần trước', NOW - 72 * H)
  // echo của worker QUOTE nguyên văn item cũ — KHÔNG được tính là "được nhắc"
  M('báo cáo: việc cũ lãng quên còn treo đã xử lý xong', NOW - 2 * H, 'worker')
  db.close()
  const journal = join(notesDir, 'alpha.md')
  writeFileSync(journal, [
    '- [x] việc đã xong hôm nay',
    '- [ ] CEO duyệt grid-seat cho smith',
    '- [ ] việc cũ lãng quên còn treo',
    '',
  ].join('\n'))
  return { root, chat, appData, journal, env: { ...process.env, ORCA_APP_DATA: appData, TEAM_CHAT_DIR: chat } }
}

test('CLI tự đóng item nhắc cuối >48h, GIỮ item có tin <48h, ghi state + summary đo được', () => {
  const s = scenario()
  try {
    const r = spawnSync('node', [CLI, 'alpha'], { env: s.env, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    const out = JSON.parse(r.stdout.split('\n')[0])
    assert.equal(out.autoClosed, 1, 'đóng đúng 1 item cũ')
    assert.equal(out.openAfter, 1, 'item active còn mở')
    const text = readFileSync(s.journal, 'utf8')
    assert.ok(text.includes('- [ ] CEO duyệt grid-seat cho smith'), 'item active nguyên vẹn')
    assert.ok(text.includes('- [x] việc cũ lãng quên còn treo — [auto-close'), 'item cũ flip + suffix')
    assert.ok(text.includes('nhắc cuối'), 'suffix có mốc nhắc cuối')
    const state = JSON.parse(readFileSync(join(s.chat, 'notes', '.journal-clean.alpha.md'.replace('.md', '') + '.json'), 'utf8'))
    assert.ok(state.__meta__.lastSweepClosed.length === 1, 'state list sweep cuối')
    assert.ok(state['- [ ] CEO duyệt grid-seat cho smith'], 'state có age item active')
  } finally { rmSync(s.root, { recursive: true, force: true }) }
})

test('CLI chạy lần 2 (idempotent) — không đóng thêm, journal giữ nguyên', () => {
  const s = scenario()
  try {
    spawnSync('node', [CLI, 'alpha'], { env: s.env, encoding: 'utf8' })
    const after1 = readFileSync(s.journal, 'utf8')
    const r2 = spawnSync('node', [CLI, 'alpha'], { env: s.env, encoding: 'utf8' })
    assert.equal(r2.status, 0, r2.stderr)
    const out2 = JSON.parse(r2.stdout.split('\n')[0])
    assert.equal(out2.autoClosed, 0, 'lần 2 không đóng thêm')
    assert.equal(readFileSync(s.journal, 'utf8'), after1, 'journal ổn định')
  } finally { rmSync(s.root, { recursive: true, force: true }) }
})
