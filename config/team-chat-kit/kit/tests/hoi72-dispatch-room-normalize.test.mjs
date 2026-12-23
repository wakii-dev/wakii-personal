#!/usr/bin/env node
// HOI-72 — 2 fix gốc:
// (1) --require-plan-approval là cờ LOCAL → bóc khỏi ARGS trước orchestration
//     (trước đây "Unknown flag" → orchestration TỪ CHỐI → 7/7 spawn rơi fallback grid)
// (2) room id normalize '#' đầu id — '#orca' tạo room ma, DONE rơi nhầm room
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const BIN_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin')
const ORCH = join(BIN_DIR, 'team-orch')
const CHAT = join(BIN_DIR, 'team-chat')

// ── Fix 1: worker-start orchestration nhận args SẠCH (không cờ LOCAL) ──
const root = mkdtempSync(join(tmpdir(), 'hoi72-'))
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })
const fakeOrca = join(root, 'orca')
const argsLog = join(root, 'orca-args.log')
writeFileSync(fakeOrca, `#!/bin/bash
echo "$*" >> '${argsLog}'
if [ "$1" = "terminal" ] && [ "$2" = "list" ]; then
  echo '{"result":{"terminals":[{"handle":"term_cap","tabId":"t1","leafId":"l1"}]}}'; exit 0
fi
if [ "$1" = "terminal" ] && [ "$2" = "split" ]; then
  echo '{"result":{"split":{"handle":"term_t2"}}}'; exit 0
fi
if [ "$1" = "terminal" ] && [ "$2" = "read" ]; then echo 'Claude Code ready'; exit 0; fi
if [ "$1" = "orchestration" ] && [ "$2" = "worker-start" ]; then
  for a in "$@"; do
    if [ "$a" = "--require-plan-approval" ] || [ "$a" = "--room" ]; then
      echo '{"ok":false,"error":{"code":"invalid_argument","message":"Unknown flag"}}' >&2; exit 1
    fi
  done
  echo '{"result":{"worker":{"id":"w1","terminalHandle":"term_t2"}}}'; exit 0
fi
echo '{"result":{}}'
`)
chmodSync(fakeOrca, 0o755)
const appData = join(root, 'appdata'); mkdirSync(join(appData, 'team-chat'), { recursive: true })
const env = { ...process.env, ORCA_BIN: fakeOrca, ORCA_APP_DATA: appData, HOME: root,
  TEAM_TASK_GATES_DIR: join(root, 'gates'), TEAM_REPO_ID: 'r1',
  ORCA_AGENT_PANE: 'term_cap', TEAM_AUTO_CLOSE_WATCH_MAX_RUNTIME: '3' }
const dbPath = join(appData, 'team-chat', 'team-chat.db'); initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('orca', 'open', ?)").run(Date.now()) // room pre-create (task-1: send không tự tạo room)
db.prepare("INSERT INTO workers (pane, name, room, worktree) VALUES ('term_cap', 'captain', 'orca', '')").run()

const out = execFileSync(ORCH, ['worker-start', '--task', 'task_72', '--require-plan-approval',
  '--name', 'smith-x', '--worktree', 'explicit:' + root, '--repo', 'r1', '--run', 'run_1',
  '--room', '#orca'], { env, encoding: 'utf8' })
const orchArgs = readFileSync(argsLog, 'utf8').split('\n').find((l) => l.includes('worker-start')) || ''
if (orchArgs.includes('--require-plan-approval') || orchArgs.includes('--room')) {
  console.error('FAIL: cờ LOCAL vẫn lọt sang orchestration: ' + orchArgs); process.exit(1)
}
if (!orchArgs.includes('--terminal')) { console.error('FAIL: split path không chạy (không có --terminal): ' + orchArgs); process.exit(1) }
const reg = db.prepare("SELECT room FROM workers WHERE pane = 'term_t2'").get()
if (!reg || reg.room !== 'orca') { console.error('FAIL: REG room kỳ vọng orca, got ' + JSON.stringify(reg)); process.exit(1) }
const rcpt = db.prepare("SELECT room, payload FROM messages WHERE payload LIKE '%RECEIPT spawned%'").get()
if (!rcpt || rcpt.room !== 'orca') { console.error('FAIL: RECEIPT spawned không rơi room orca: ' + JSON.stringify(rcpt)); process.exit(1) }
const fallback = db.prepare("SELECT 1 FROM messages WHERE payload LIKE '%RECEIPT fallback%'").get()
if (fallback) { console.error('FAIL: vẫn rơi fallback grid'); process.exit(1) }
if (!/plan-gate OPEN/.test(out)) { console.error('FAIL: PLAN=1 marker mất sau khi bóc cờ: ' + out); process.exit(1) }
console.log('PASS fix 1: orchestration nhận args sạch, REG/RECEIPT room orca, plan-gate vẫn OPEN')

// ── Fix 1b: --task nhiều dòng (PROJECT CARD đính kèm) → orchestration nhận id trần ──
const multilineTask = 'task_99de02606b98\n[PROJECT CARD · wakii.yaml]\n- name=wakii-desktop\n- stack=Electron · TypeScript · pnpm · vitest'
execFileSync(ORCH, ['worker-start', '--task', multilineTask, '--require-plan-approval',
  '--name', 'mason-x', '--worktree', 'explicit:' + root, '--repo', 'r1', '--run', 'run_1',
  '--room', '#orca'], { env, encoding: 'utf8' })
const orchArgs2 = readFileSync(argsLog, 'utf8').split('\n').filter((l) => l.includes('worker-start'))
const lastInv = orchArgs2[orchArgs2.length - 1] || ''
const tidIdx = lastInv.indexOf('--task')
const tidVal = tidIdx >= 0 ? lastInv.slice(tidIdx).split(' ')[1] : ''
if (tidVal !== 'task_99de02606b98') {
  console.error('FAIL: orchestration phải nhận id trần task_99de02606b98, got: ' + JSON.stringify(tidVal)); process.exit(1)
}
if (lastInv.includes('PROJECT CARD')) { console.error('FAIL: card text vẫn lọt sang orchestration'); process.exit(1) }
const regMason = db.prepare("SELECT task FROM workers WHERE name = 'mason'").get()
if (!regMason || !regMason.task.includes('PROJECT CARD')) {
  console.error('FAIL: REG phải giữ nguyên task đầy đủ (brief/fallback cần), got ' + JSON.stringify(regMason)); process.exit(1)
}
console.log('PASS fix 1b: --task nhiều dòng → orchestration nhận id trần, REG giữ task đầy đủ')

// ── Fix 2: team-chat normalize '#room' + default-picker bỏ room ma ──
const root2 = mkdtempSync(join(tmpdir(), 'hoi72-chat-'))
const appData2 = join(root2, 'appdata'); mkdirSync(join(appData2, 'team-chat'), { recursive: true })
const dbPath2 = join(appData2, 'team-chat', 'team-chat.db'); initTeamDb(dbPath2)
const db2 = new DatabaseSync(dbPath2)
const at = Date.now()
db2.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('#ghost', 'open', ?)").run(at)
db2.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('real', 'open', ?)").run(at + 1) // mới hơn nhưng không '#'
const env2 = { ...process.env, ORCA_APP_DATA: appData2, HOME: root2 }
delete env2.ORCA_AGENT_PANE; delete env2.ORCA_TERMINAL_HANDLE
execFileSync(CHAT, ['send', 'msg-tagged', '--from', 'tester', '--channel', '#real'], { env: env2, encoding: 'utf8' })
const tagged = db2.prepare("SELECT room FROM messages WHERE payload LIKE '%msg-tagged%'").get()
if (!tagged || tagged.room !== 'real') { console.error('FAIL: send --channel #real rơi room ' + JSON.stringify(tagged)); process.exit(1) }
execFileSync(CHAT, ['send', 'msg-default', '--from', 'tester'], { env: env2, encoding: 'utf8' })
const def = db2.prepare("SELECT room FROM messages WHERE payload LIKE '%msg-default%'").get()
if (!def || def.room !== 'real') { console.error('FAIL: default room kỳ vọng real (bỏ #ghost), got ' + JSON.stringify(def)); process.exit(1) }
if (!db2.prepare("SELECT 1 FROM rooms WHERE id = '#ghost'").get()) { console.error('FAIL: room ma bị xoá — chỉ không chọn làm default'); process.exit(1) }
const readOut = execFileSync(CHAT, ['read', '--last', '5', '--channel', '#real'], { env: env2, encoding: 'utf8' })
if (!readOut.includes('msg-tagged')) { console.error('FAIL: read --channel #real không thấy tin: ' + readOut); process.exit(1) }
console.log('PASS fix 2: team-chat normalize #room, default-picker bỏ room ma')
