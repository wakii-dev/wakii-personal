// HOI-25 slice 2 — captain-session-reg.py (pane persistence, [PLAN] duyệt
// 14/11): record stdin SessionStart JSON + ORCA_PANE_KEY → kv
// captain.session.pane.<paneKey>; fail-safe TỔNG THỂ exit 0. Chạy:
// node --test tests/captain-session-reg-tests.mjs
import { execFile, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'

const run = promisify(execFile)
const script = join(import.meta.dirname, '..', 'kit', 'lib', 'captain-session-reg.py')

let dir, appData, dbFile

// spawnSync (KHÔNG execFile — execFile không có option `input`, stdin không
// đóng → python chờ stdin.read() treo vô hạn).
const record = (raw, paneKey, envOver = {}) => {
  const r = spawnSync('python3', [script], {
    env: { ...process.env, ORCA_APP_DATA: appData, ORCA_PANE_KEY: paneKey, ...envOver },
    input: raw,
    encoding: 'utf8',
    timeout: 10_000,
  })
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' }
}

const kv = (key) =>
  run('sqlite3', [dbFile, `SELECT value FROM kv WHERE key='${key}'`]).then((r) => r.stdout.trim())

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'captain-session-reg-'))
  appData = join(dir, 'appdata')
  mkdirSync(join(appData, 'team-chat'), { recursive: true })
  dbFile = join(appData, 'team-chat', 'team-chat.db')
  await run('sqlite3', [dbFile, 'CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER);'])
})

after(() => rmSync(dir, { recursive: true, force: true }))

const payload = JSON.stringify({ session_id: '6ec1960f-bd14-440b-880c-1548b874b1fd', cwd: '/Users/x/repo' })

test('record đầy đủ → kv captain.session.pane.<paneKey> = {sessionId, cwd}', async () => {
  const r = record(payload, 'tab1:leaf1')
  assert.equal(r.code, 0)
  const raw = await kv('captain.session.pane.tab1:leaf1')
  const v = JSON.parse(raw)
  assert.equal(v.sessionId, '6ec1960f-bd14-440b-880c-1548b874b1fd')
  assert.equal(v.cwd, '/Users/x/repo')
})

test('record lại cùng paneKey → REPLACE (session mới ghi đè cũ)', async () => {
  record(JSON.stringify({ session_id: 'new-session-id', cwd: '/Users/x/repo' }), 'tab1:leaf1')
  const v = JSON.parse(await kv('captain.session.pane.tab1:leaf1'))
  assert.equal(v.sessionId, 'new-session-id')
})

test('thiếu ORCA_PANE_KEY → không ghi, vẫn exit 0', async () => {
  const r = record(payload, '')
  assert.equal(r.code, 0)
  assert.equal(await kv('captain.session.pane.tab2:leaf2'), '')
})

test('thiếu session_id → không ghi, vẫn exit 0', async () => {
  const r = record('{"cwd":"/x"}', 'tab3:leaf3')
  assert.equal(r.code, 0)
  assert.equal(await kv('captain.session.pane.tab3:leaf3'), '')
})

test('JSON hỏng → exit 0 im (fail-safe)', async () => {
  const r = record('not-json{{', 'tab4:leaf4')
  assert.equal(r.code, 0)
})

test('DB thiếu (kv table chưa init) → exit 0 im, KHÔNG crash hook', async () => {
  mkdirSync(join(dir, 'ghost', 'team-chat'), { recursive: true })
  // DB file không tồn tại — sqlite tạo DB rỗng không có bảng kv → OperationalError → nuốt
  const r = record(payload, 'tab5:leaf5', { ORCA_APP_DATA: join(dir, 'ghost') })
  assert.equal(r.code, 0)
})

test('parse_payload: stdin rỗng → bỏ qua', async () => {
  const r = record('', 'tab6:leaf6')
  assert.equal(r.code, 0)
  assert.equal(await kv('captain.session.pane.tab6:leaf6'), '')
})
