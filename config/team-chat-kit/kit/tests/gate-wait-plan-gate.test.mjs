#!/usr/bin/env node
// Defect 05/12 — D3: lệnh poll 'bash -c until…grep RECEIPT' trong brief bị
// story-guard-plan-gate chặn (chữ ký loop/ghi) → worker không có đường chờ bền
// → end turn đứng idle (weaver2/smith). Fix: team-orch gate-wait — loop nằm
// TRONG bin, khớp marker theo CẢ worktree lẫn cwd trần + DB gates approved.
// RED trước patch: subcommand chưa tồn tại → exit != 0.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ORCH = join(HERE, '..', 'bin', 'team-orch')
const root = mkdtempSync(join(tmpdir(), 't-gate-wait-'))
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })
const appData = join(root, 'appdata')
mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const gates = join(root, 'gates'); mkdirSync(gates, { recursive: true })
const b64 = (s) => Buffer.from(s).toString('base64url')
const marker = (p, open) => { mkdirSync(gates, { recursive: true }); writeFileSync(join(gates, b64(p) + '.json'), JSON.stringify({ taskId: null, planGateOpen: open, worktreePath: p })) }
const env = { ...process.env, HOME: root, ORCA_APP_DATA: appData, TEAM_TASK_GATES_DIR: gates, ORCA_AGENT_PANE: '' }
const rootR = realpathSync(root) // cwd trần của spawn là path VẬT LÝ (/private/…) — marker phải ghi cùng dạng
const die = (m) => { console.error('FAIL: ' + m); process.exit(1) }
const run = (args, opts = {}) => spawnSync('bash', [ORCH, 'gate-wait', ...args], { env, cwd: rootR, encoding: 'utf8', timeout: 25000, ...opts })

// 1) marker cwd trần đã CLOSED → exit 0 NGAY (không chờ timeout)
marker(rootR, false)
let r = run(['--worktree', '/nowhere/wt'])
process.stdout.write('[case1 rc=' + r.status + ' sig=' + r.signal + ' out=' + String(r.stdout).slice(0,80) + ' err=' + String(r.stderr).slice(0,80) + ']\n');
if (r.status !== 0) die('case1: marker cwd CLOSED nhưng gate-wait exit ' + r.status + ' (RED: subcommand chưa có / sai)')
console.log('PASS case1: marker cwd trần CLOSED → thoát ngay')

// 2) marker cwd OPEN, được đóng sau 2s → exit 0 trong vòng poll kế
marker(rootR, true)
const { spawn } = await import('node:child_process')
spawn('bash', ['-c', `sleep 2; printf '{"taskId":null,"planGateOpen":false,"worktreePath":"${root}"}\\n' > '${gates}/${b64(rootR)}.json'`], { detached: true, stdio: 'ignore' }).unref()
r = run(['--worktree', '/nowhere/wt'])
if (r.status !== 0) die('case2: marker được đóng sau 2s nhưng gate-wait exit ' + r.status)
console.log('PASS case2: marker đóng giữa chừng → exit 0')

// 3) marker OPEN, timeout 1s → exit 1 (không loop vô hạn)
marker(rootR, true)
r = run(['--worktree', '/nowhere/wt', '--timeout', '1'])
if (r.status !== 1) die('case3: marker mở + timeout 1s phải exit 1, nhận ' + r.status)
console.log('PASS case3: timeout → exit 1 (không chờ vô hạn)')

// 4) không marker nhưng DB gates approved theo worktree → exit 0 (vụ 20:58:
//    resolve qua MCP chỉ chạm DB row)
const db = new DatabaseSync(dbPath)
db.prepare("INSERT INTO gates (id, kind, worktree, status, created_at) VALUES ('pg-x', 'plan', ?, 'approved', ?)").run('/private/tmp/wt/x', Date.now())
r = run(['--worktree', '/tmp/wt/x']) // logical input, DB giữ physical — khớp qua realpath
if (r.status !== 0) die('case4: DB gate approved theo worktree (realpath) nhưng exit ' + r.status)
console.log('PASS case4: DB gates approved khớp qua realpath → exit 0')

// 5) (weaver2) marker mở theo cwd, gate-wait nhắm worktree khác chưa có gate
//    + timeout ngắn → vẫn exit 1: KHÔNG tự mở gate khi chưa có sự thật CLOSED
marker(rootR, true)
r = run(['--worktree', '/other/wt', '--timeout', '1'])
if (r.status !== 1) die('case5: gate khác chưa CLOSED phải tiếp tục chờ/timeout, nhận exit ' + r.status)
console.log('PASS case5: gate khác chưa CLOSED → không tự khai CLOSED')

console.log('PASS gate-wait-plan-gate: tất cả 5 case')
