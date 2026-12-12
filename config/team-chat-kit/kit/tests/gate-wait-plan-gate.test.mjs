#!/usr/bin/env node
// Defect 05/12 — D3: lệnh poll 'bash -c until…grep RECEIPT' trong brief bị
// story-guard-plan-gate chặn → worker không có đường chờ bền. Fix: team-orch
// gate-wait — loop nằm TRONG bin, khớp marker theo CẢ worktree lẫn cwd trần.
// R2.0 recipe (finding #14): marker = ý định hiện tại; DB gates chỉ fallback
// khi không marker — gate mới không bị DB approved CŨ cùng worktree bypass.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const ORCH = join(import.meta.dirname, '..', 'bin', 'team-orch')
const root = mkdtempSync(join(tmpdir(), 't-gate-wait-'))
process.on('exit', () => {
  try {
    execFileSync('pkill', ['-f', root], { stdio: 'ignore' })
  } catch {}
})
const appData = join(root, 'appdata')
mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const gates = join(root, 'gates')
mkdirSync(gates, { recursive: true })
const b64 = (s) => Buffer.from(s).toString('base64url')
const marker = (p, open) => {
  mkdirSync(gates, { recursive: true })
  writeFileSync(
    join(gates, `${b64(p)}.json`),
    JSON.stringify({ taskId: null, planGateOpen: open, worktreePath: p })
  )
}
const clearMarker = (p) => {
  rmSync(join(gates, `${b64(p)}.json`), { force: true })
}
const env = {
  ...process.env,
  HOME: root,
  ORCA_APP_DATA: appData,
  TEAM_TASK_GATES_DIR: gates,
  ORCA_AGENT_PANE: ''
}
const rootR = realpathSync(root) // cwd trần của spawn là path VẬT LÝ (/private/…)
const die = (m) => {
  console.error(`FAIL: ${m}`)
  process.exit(1)
}
const run = (args, opts = {}) =>
  spawnSync('bash', [ORCH, 'gate-wait', ...args], {
    env,
    cwd: rootR,
    encoding: 'utf8',
    timeout: 25000,
    ...opts
  })

// 1) marker cwd trần đã CLOSED → exit 0 NGAY (không chờ timeout)
marker(rootR, false)
let r = run(['--worktree', '/nowhere/wt'])
if (r.status !== 0) {
  die(`case1: marker cwd CLOSED nhưng gate-wait exit ${r.status}`)
}
console.log('PASS case1: marker cwd trần CLOSED → thoát ngay')

// 2) marker cwd OPEN, được đóng sau 2s → exit 0 trong vòng poll kế
marker(rootR, true)
const { spawn } = await import('node:child_process')
spawn(
  'bash',
  [
    '-c',
    `sleep 2; printf '{"taskId":null,"planGateOpen":false,"worktreePath":"${rootR}"}\n' > '${gates}/${b64(rootR)}.json'`
  ],
  { detached: true, stdio: 'ignore' }
).unref()
r = run(['--worktree', '/nowhere/wt'])
if (r.status !== 0) {
  die(`case2: marker được đóng sau 2s nhưng gate-wait exit ${r.status}`)
}
console.log('PASS case2: marker đóng giữa chừng → exit 0')

// 3) marker OPEN, timeout 1s → exit 1 (không loop vô hạn)
marker(rootR, true)
r = run(['--worktree', '/nowhere/wt', '--timeout', '1'])
if (r.status !== 1) {
  die(`case3: marker mở + timeout 1s phải exit 1, nhận ${r.status}`)
}
console.log('PASS case3: timeout → exit 1 (không chờ vô hạn)')

// 4) KHÔNG marker + DB gates approved theo worktree (realpath) → exit 0 (vụ
//    20:58: resolve qua MCP chỉ chạm DB row) — DB là fallback hợp lệ.
const db = new DatabaseSync(dbPath)
db.prepare(
  "INSERT INTO gates (id, kind, worktree, status, created_at) VALUES ('pg-x', 'plan', ?, 'approved', ?)"
).run('/private/tmp/wt/x', Date.now())
clearMarker(rootR)
r = run(['--worktree', '/tmp/wt/x'])
if (r.status !== 0) {
  die(`case4: DB gate approved theo worktree (realpath, không marker) nhưng exit ${r.status}`)
}
console.log('PASS case4: DB gates approved khớp qua realpath (fallback không marker) → exit 0')

// 4b) recipe: marker OPEN + DB approved CŨ cùng worktree → vẫn OPEN — không
//     bị gate lịch sử bypass (bug run-heartbeat-1/2: CLOSED sau 185ms).
marker(rootR, true)
r = run(['--worktree', '/tmp/wt/x', '--timeout', '1'])
if (r.status !== 1) {
  die(`case4b: marker OPEN phải thắng DB approved cũ (timeout exit 1), nhận ${r.status}`)
}
console.log('PASS case4b: marker OPEN thắng DB approved cũ → gate mới không bị bypass')
clearMarker(rootR)

// 5) (weaver2) marker mở theo cwd, gate-wait nhắm worktree khác chưa có gate
//    + timeout ngắn → vẫn exit 1: KHÔNG tự khai CLOSED khi chưa có sự thật
marker(rootR, true)
r = run(['--worktree', '/other/wt', '--timeout', '1'])
if (r.status !== 1) {
  die(`case5: gate khác chưa CLOSED phải tiếp tục chờ/timeout, nhận exit ${r.status}`)
}
console.log('PASS case5: gate khác chưa CLOSED → không tự khai CLOSED')

// 6) #12 fence: gate recipe (taskId recipe:…) chặn bot — thiếu --owner exit 5;
//    có --owner thì qua như owner; gate thường (taskId khác) không cần --owner.
const runResolve = (args) =>
  spawnSync('bash', [ORCH, 'gate-resolve', ...args], { env, cwd: rootR, encoding: 'utf8', timeout: 15000 })
db.prepare("INSERT INTO gates (id, kind, worktree, status, created_at) VALUES ('recipe:run-x:g1', 'plan', '/tmp/wt/rx', 'pending', ?)").run(Date.now())
marker('/tmp/wt/rx', true)
import { writeFileSync as wfs } from 'node:fs'
wfs(join(gates, `${b64('/tmp/wt/rx')}.json`), JSON.stringify({ taskId: 'recipe:run-x:g1', planGateOpen: true, worktreePath: '/tmp/wt/rx' }))
r = runResolve(['--plan', '--worktree', '/tmp/wt/rx'])
if (r.status !== 5) { die(`case6: gate recipe thiếu --owner phải exit 5, nhận ${r.status}`) }
console.log('PASS case6: gate recipe thiếu --owner → TỪ CHỐI (exit 5)')
r = runResolve(['--plan', '--owner', '--worktree', '/tmp/wt/rx'])
if (r.status !== 0) { die(`case6b: owner (--owner) phải resolve được, nhận ${r.status}`) }
console.log('PASS case6b: --owner resolve gate recipe → exit 0')
clearMarker('/tmp/wt/rx')
r = runResolve(['--plan', '--worktree', '/tmp/wt/x'])
if (r.status !== 0) { die(`case6c: gate thường không cần --owner, nhận ${r.status}`) }
console.log('PASS case6c: gate thường không cần --owner')
// 6d) fence nhánh DB: KHÔNG marker nhưng pending recipe gate row tồn tại → vẫn chặn.
db.prepare("INSERT INTO gates (id, kind, worktree, status, created_at) VALUES ('recipe:run-y:g2', 'plan', '/tmp/wt/ry', 'pending', ?)").run(Date.now())
r = runResolve(['--plan', '--worktree', '/tmp/wt/ry'])
if (r.status !== 5) { die(`case6d: pending recipe gate KHÔNG marker phải exit 5, nhận ${r.status} (${String(r.stderr).slice(0, 120)})`) }
console.log('PASS case6d: nhánh DB cũng chặn (không marker)')

console.log('PASS gate-wait-plan-gate: đủ 10 case')
