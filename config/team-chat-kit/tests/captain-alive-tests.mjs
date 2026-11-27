// task_5a37ab65eea8 — alive-check captain đọc ROW STALE:
// - row stale (pane không còn trong terminal list live) → stdout rỗng → caller spawn
// - pane live (handle đủ) → in handle → caller skip spawn
// - REG pane dạng ngắn vs handle full UUID → prefix match 2 chiều (parity supervisor)
// - room filter: captain room khác không tính là online của room này
// - instance pin: DB đọc theo ORCA_APP_DATA, không nhầm fixture instance khác
// Script sống ở kit/lib/captain-alive.py (tách từ inline heredoc của
// kit/bin/team-captain-spawn để test được — không chạy cả bin).
// Chạy: node --test tests/captain-alive-tests.mjs
import { execFile } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'

const run = promisify(execFile)
const script = join(import.meta.dirname, '..', 'kit', 'lib', 'captain-alive.py')

const FULL = 'term_ec51c6eb-9cb5-46fd-845d-22c8539ae764'
const OTHER = 'term_11111111-2222-3333-4444-555555555555'

let dir, fakeOrca, appData, otherData

function seedDb(dataDir, rows) {
  const tc = join(dataDir, 'team-chat')
  mkdirSync(tc, { recursive: true })
  const db = join(tc, 'team-chat.db')
  return run('/bin/bash', ['-c',
    `sqlite3 "${db}" "CREATE TABLE IF NOT EXISTS workers (pane TEXT PRIMARY KEY, name TEXT NOT NULL, room TEXT NOT NULL); ${rows}"`])
}

const check = (appDataDir, room = 'orca') =>
  run('python3', [script, fakeOrca, room], { env: { ...process.env, ORCA_APP_DATA: appDataDir } })
    .then((r) => r.stdout.trim())

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'captain-alive-'))
  fakeOrca = join(dir, 'orca')
  appData = join(dir, 'appdata')
  otherData = join(dir, 'otherdata')
  // fake-orca: terminal list live = 2 handle đầy đủ (FULL = captain #orca sống,
  // OTHER = pane sống nhưng thuộc room khác)
  writeFileSync(fakeOrca, `#!/bin/bash
if [ "$1" = "terminal" ] && [ "$2" = "list" ]; then
  echo '{"result":{"terminals":[{"handle":"${FULL}"},{"handle":"${OTHER}"}]}}'
else
  echo '{"result":{}}'
fi
`)
  chmodSync(fakeOrca, 0o755)
  await Promise.all([
    seedDb(appData,
      `INSERT INTO workers VALUES ('${FULL}','captain','orca');` +
      `INSERT INTO workers VALUES ('term_dead','captain','orca');` +
      `INSERT INTO workers VALUES ('${FULL.slice(0, 17)}','captain','other');`),
    seedDb(otherData, `INSERT INTO workers VALUES ('${OTHER}','captain','orca');`),
    seedDb(join(dir, 'solo'), `INSERT INTO workers VALUES ('term_dead','captain','orca');`),
    seedDb(join(dir, 'short'), `INSERT INTO workers VALUES ('${FULL.slice(0, 17)}','captain','orca');`),
    seedDb(join(dir, 'xroom'), `INSERT INTO workers VALUES ('${OTHER}','captain','other');`),
  ])
})

after(() => { rmSync(dir, { recursive: true, force: true }) })

test('row stale — pane không trong live set → stdout rỗng (caller sẽ spawn)', async () => {
  assert.equal(await check(join(dir, 'solo')), '')
})

test('pane live — handle đủ trong live set → in handle (caller skip spawn)', async () => {
  assert.equal(await check(appData), FULL)
})

test('REG pane dạng ngắn — prefix match 2 chiều với handle full', async () => {
  assert.equal(await check(join(dir, 'short')), FULL.slice(0, 17))
})

test('ORCA_APP_DATA thắng — row instance khác không lọt', async () => {
  // otherData có captain OTHER (không trong live set) — đọc nhầm otherData → sai
  const r = await run('python3', [script, fakeOrca, 'orca'],
    { env: { ...process.env, ORCA_APP_DATA: appData, ORCA_USER_DATA_PATH: otherData } })
  assert.equal(r.stdout.trim(), FULL)
})

test('room không khớp → captain room khác không tính là online', async () => {
  // xroom: duy nhất row OTHER (pane LIVE) nhưng room 'other' — hỏi room 'orca'
  // phải rỗng (OTHER sống không biến captain #orca thành online)
  assert.equal(await check(join(dir, 'xroom'), 'orca'), '')
})
