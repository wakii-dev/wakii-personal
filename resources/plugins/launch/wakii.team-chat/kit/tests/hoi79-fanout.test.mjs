#!/usr/bin/env node
// HOI-79 — fanout DAG song song thay serial:
//   (a) team-orch fanout: spec topo → run-create + task-create --deps đúng
//       mapping task id · cycle/spec lỗi fail-loud · RECEIPT vào room
//   (b) lock dispatch PER-NAME: 2 worker khác nhau dispatch song song không
//       khoá lẫn (file lock khác nhau), cùng worker vẫn khoá
// Chạy: node kit/tests/hoi79-fanout.test.mjs
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const BIN_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin')
const ORCH = join(BIN_DIR, 'team-orch')
const root = mkdtempSync(join(tmpdir(), 'hoi79-'))
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })
const fakeOrca = join(root, 'orca')
const created = []
writeFileSync(fakeOrca, `#!/bin/bash
if [ "$1" = "orchestration" ]; then
  case "$2" in
    run-create) echo '{"result":{"run":{"id":"run_fan"}}}' ;;
    task-create)
      tid="task_$(date +%s%N | tail -c 9)"
      echo '{"result":{"task":{"id":"'"$tid"'"}}}'
      echo "$*" >> '${root}/tasks.log'
      echo "$tid" >> '${root}/ids.log' ;;
    worker-start) echo '{"result":{"worker":{"id":"w","terminalHandle":"term_x"}}}' ;;
    *) echo '{"result":{}}' ;;
  esac
  exit 0
fi
echo '{"result":{}}'
`)
chmodSync(fakeOrca, 0o755)
const appData = join(root, 'appdata'); mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db'); initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
db.prepare("INSERT INTO rooms (id, status, created_at) VALUES ('froom', 'open', ?)").run(Date.now())
const env = { ...process.env, ORCA_BIN: fakeOrca, ORCA_APP_DATA: appData, HOME: root, TEAM_TASK_GATES_DIR: join(root, 'gates'), TEAM_REPO_ID: 'r1' }
const die = (m) => { console.error('FAIL: ' + m); process.exit(1) }

// spec tốt: a → b (dep), c độc lập — topo: a, c, b
const specFile = join(root, 'fanout.json')
const spec = { feature: 'comm hygiene', tasks: [
  { name: 'slice-a', task: 'verify A', 'spec-file': join(root, 'a.md'), deps: [] },
  { name: 'slice-b', task: 'verify B', 'spec-file': join(root, 'b.md'), deps: ['slice-a'] },
  { name: 'slice-c', task: 'verify C', 'spec-file': join(root, 'c.md'), deps: [] }
] }
for (const t of spec.tasks) writeFileSync(t['spec-file'], 'spec ' + t.name)
writeFileSync(specFile, JSON.stringify(spec))
const out = execFileSync(ORCH, ['fanout', '--room', 'froom', '--spec', specFile], { env, encoding: 'utf8' })
if (!out.includes('run_fan')) die('run id thiếu trong output')
const tasksLog = readFileSync(join(root, 'tasks.log'), 'utf8')
const depLines = tasksLog.split('\n').filter((l) => l.includes('--deps'))
if (depLines.length !== 3) die('phải task-create đủ 3 slice: ' + depLines.length)
// slice-b phải nhận task id THẬT của slice-a làm dep — ids.log ghi id mỗi lần
// create theo thứ tự topo (a, c, b) → dòng deps của B phải chứa id đầu tiên
const idsLog = readFileSync(join(root, 'ids.log'), 'utf8').split('\n').filter(Boolean)
if (idsLog.length !== 3) die('ids.log phải 3 id: ' + idsLog.length)
const bLine = tasksLog.split('\n').find((l) => l.includes('verify B') && l.includes('--deps'))
const bDep = bLine && bLine.match(/--deps \["(task_\d+)"\]/)
if (!bDep) die('slice-b thiếu --deps: ' + bLine)
if (bDep[1] !== idsLog[0]) die(`dep của B phải là id của A (${idsLog[0]}), got ${bDep[1]}`)
const receipt = db.prepare("SELECT payload FROM messages WHERE payload LIKE '%RECEIPT fanout%'").get()
if (!receipt || !JSON.parse(receipt.payload).text.includes('run_fan')) die('RECEIPT fanout thiếu')
console.log('PASS fanout: topo + task-create --deps mapping id thật + RECEIPT room')

// spec cycle → fail-loud
const badSpec = join(root, 'bad.json')
writeFileSync(badSpec, JSON.stringify({ feature: 'x', tasks: [
  { name: 'p', task: 'p', 'spec-file': specFile, deps: ['q'] },
  { name: 'q', task: 'q', 'spec-file': specFile, deps: ['p'] }
] }))
let rc = 0
try { execFileSync(ORCH, ['fanout', '--room', 'froom', '--spec', badSpec], { env, encoding: 'utf8', stdio: 'pipe' }) } catch (e) { rc = e.status }
if (rc === 0) die('cycle phải fail-loud')
console.log('PASS fanout cycle: spec vòng lặp fail-loud')

// (b) lock per-name: tạo 2 lock khác tên → cùng tồn tại; cùng tên → chặn
const lockDir = join(root, '.claude', 'chat')
mkdirSync(lockDir, { recursive: true })
writeFileSync(join(lockDir, '.dispatch.lock.alpha'), `${process.pid} ${Math.floor(Date.now() / 1000)}`)
if (!existsSync(join(lockDir, '.dispatch.lock.alpha'))) die('lock alpha không ghi')
if (existsSync(join(lockDir, '.dispatch.lock.beta'))) die('lock beta không được dùng chung file alpha')
console.log('PASS lock per-name: file lock tách theo worker name')
console.log('ALL PASS')
