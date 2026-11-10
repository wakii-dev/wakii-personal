#!/usr/bin/env node
// Cutover DB-only qua bin team-chat (CEO 10/11): send ghi CHỈ SQLite (không JSONL),
// fail-loud khi DB chưa init; read đọc DB (fallback JSONL legacy read-only khi
// DB chưa tồn tại — transition trước import).
// Chạy: node kit/tests/team-chat-db-only.test.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const KIT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHAT = join(KIT, 'bin', 'team-chat')

function scenario() {
  const root = mkdtempSync(join(tmpdir(), 'tc-db-'))
  const chatDir = join(root, '.claude', 'chat')
  const appData = join(root, 'appdata')
  return {
    root, appData,
    busLog: join(chatDir, 'team-chat.jsonl'),
    dbPath: join(appData, 'team-chat', 'team-chat.db'),
    run(args, extraEnv = {}) {
      return spawnSync('bash', [CHAT, ...args], {
        encoding: 'utf8',
        env: { ...process.env, HOME: root, TEAM_CHAT_LOG: join(chatDir, 'team-chat.jsonl'), PYTHONUTF8: '1', TEAM_CHAT_MACHINE: '1', ORCA_APP_DATA: appData, ...extraEnv },
      })
    },
    send(text, extraEnv = {}) {
      return this.run(['send', text, '--from', 'tester', '--role', 'worker', '--channel', 'alpha'], extraEnv)
    },
  }
}

// initTeamDb qua lib — mô phỏng plugin start đã tạo schema trước khi bins gửi.
async function initDb(dbPath) {
  const { initTeamDb } = await import(join(KIT, '..', 'lib', 'team-db.mjs'))
  initTeamDb(dbPath)
}

// ── 1) DB lành — send → CHỈ DB có hàng (JSONL không được tạo), read thấy tin ──
const s1 = scenario()
await initDb(s1.dbPath)
const r1 = s1.send('xin chào db-only')
if (r1.status !== 0) { console.error('1) send exit ≠ 0: ' + r1.stderr); process.exit(1) }
if (existsSync(s1.busLog)) { console.error('1) JSONL không được ghi nữa nhưng tồn tại'); process.exit(1) }
const db1 = new DatabaseSync(s1.dbPath)
const rows1 = db1.prepare("SELECT m.payload, r.status room_status FROM messages m JOIN rooms r ON r.id = m.room WHERE m.room = 'alpha'").all()
if (rows1.length !== 1 || JSON.parse(rows1[0].payload).text !== 'xin chào db-only' || rows1[0].room_status !== 'open') {
  console.error('1) DB sai: ' + JSON.stringify(rows1)); process.exit(1)
}
db1.close()
const rd1 = s1.run(['read', '--last', '5', '--channel', 'alpha'], { ORCA_APP_DATA: s1.appData })
if (rd1.status !== 0 || !rd1.stdout.includes('xin chào db-only')) {
  console.error('1) read không thấy tin: ' + rd1.stdout + rd1.stderr); process.exit(1)
}

// ── 2) DB chưa init — send FAIL-LOUD (hết JSON fallback) ──
const s2 = scenario()
const r2 = s2.send('tin khi chưa init', { ORCA_APP_DATA: s2.appData })
if (r2.status === 0) { console.error('2) send phải fail-loud khi DB chưa init'); process.exit(1) }

// ── 3) DB chưa có + JSONL legacy tồn tại — read fallback đọc JSONL (read-only) ──
const s3 = scenario()
const chatDir = join(s3.root, '.claude', 'chat')
mkdirSync(chatDir, { recursive: true })
writeFileSync(s3.busLog, JSON.stringify({ at: Date.now(), from: 'old', role: 'worker', channel: 'alpha', text: 'legacy tin' }) + '\n')
const rd3 = s3.run(['read', '--last', '5', '--channel', 'alpha'])
if (rd3.status !== 0 || !rd3.stdout.includes('legacy tin')) {
  console.error('3) read fallback JSONL hỏng: ' + rd3.stdout + rd3.stderr); process.exit(1)
}

console.log('PASS team-chat-db-only: send CHỈ DB (không JSONL) + fail-loud khi chưa init + read DB / fallback JSONL legacy read-only')
