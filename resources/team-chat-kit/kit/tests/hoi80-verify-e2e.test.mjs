#!/usr/bin/env node
// HOI-80 — gate ảnh e2e: `team-orch verify-e2e` là lệnh máy bắt buộc trước khi
// chốt feature FE. Kiểm fail-loud + pass + RECEIPT vào đúng room:
//   thiếu file → exit 4 · file rỗng/lỗi → exit 4 · ảnh cũ >2h → exit 4
//   ảnh hợp lệ → exit 0 + copy ~/.claude/chat/media/e2e-<ticket>-<ts>.jpg
//              + tin '✅ RECEIPT verify-e2e' vào room --room
// Chạy: node kit/tests/hoi80-verify-e2e.test.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, utimesSync, existsSync, statSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'team-orch')
const root = mkdtempSync(join(tmpdir(), 'hoi80-'))
const appData = join(root, 'appdata'); mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db'); initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
const HOME = join(root, 'home'); mkdirSync(HOME, { recursive: true })
const env = { ...process.env, ORCA_APP_DATA: appData, HOME }

const die = (m) => { console.error('FAIL: ' + m); process.exit(1) }
const run = (args) => {
  let rc = 0, out = ''
  try { out = execFileSync(BIN, ['verify-e2e', ...args], { env, encoding: 'utf8', stdio: 'pipe' }) }
  catch (e) { rc = e.status; out = String(e.stderr || e) }
  return { rc, out }
}
const fakeShot = (bytes, ageS) => {
  const p = join(root, `shot-${Math.random().toString(16).slice(2)}.jpg`)
  writeFileSync(p, Buffer.alloc(bytes || 30000, 7))
  if (ageS) utimesSync(p, new Date(Date.now() - ageS * 1000), new Date(Date.now() - ageS * 1000))
  return p
}

// thiếu file → exit 4 + hướng dẫn
let r = run(['--ticket', 'HOI-99', '--room', 'orca', '--shot', join(root, 'nope.jpg')])
if (r.rc !== 4 || !r.out.includes('không có ảnh')) die('thiếu file phải exit 4: ' + r.rc + ' ' + r.out)
// file rỗng/quá nhỏ → exit 4
r = run(['--ticket', 'HOI-99', '--room', 'orca', '--shot', fakeShot(10)])
if (r.rc !== 4 || !r.out.includes('quá nhỏ')) die('ảnh quá nhỏ phải exit 4: ' + r.out)
// ảnh cũ >2h → exit 4
r = run(['--ticket', 'HOI-99', '--room', 'orca', '--shot', fakeShot(30000, 3 * 3600)])
if (r.rc !== 4 || !r.out.includes('ảnh cũ')) die('ảnh cũ phải exit 4: ' + r.out)
console.log('PASS fail-loud: thiếu/rỗng/cũ đều exit 4 kèm lý do')

// hợp lệ → exit 0 + media copied + RECEIPT vào room
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('orca', 'open', ?)").run(Date.now())
const ok = fakeShot(30000)
r = run(['--ticket', 'HOI-80', '--room', 'orca', '--shot', ok])
if (r.rc !== 0 || !r.out.includes('RECEIPT verify-e2e HOI-80')) die('pass case sai: ' + r.rc + ' ' + r.out)
const mediaDir = join(HOME, '.claude', 'chat', 'media')
const copied = existsSync(mediaDir) ? readdirSync(mediaDir).filter((f) => f.startsWith('e2e-HOI-80-')) : []
if (!copied.length) die('media không được copy vào ~/.claude/chat/media')
if (!statSync(join(mediaDir, copied[0])).size >= 30000) die('media copy sai dung lượng')
const msg = db.prepare("SELECT payload FROM messages WHERE payload LIKE '%RECEIPT verify-e2e HOI-80%'").get()
if (!msg || !JSON.parse(msg.payload).text.includes('📷e2e-HOI-80')) die('RECEIPT không rơi room orca: ' + JSON.stringify(msg))
console.log('PASS pass-case: media copy + RECEIPT 📷 vào đúng room')
console.log('ALL PASS')
