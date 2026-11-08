#!/usr/bin/env node
// T2 — team-orch: wrapper phát event + plan-gate marker theo WORKTREE PATH (§2.2/§0.3).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, appendFileSync, chmodSync, readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'team-orch')
const root = mkdtempSync(join(tmpdir(), 't-orch-'))
const fakeOrca = join(root, 'orca'); const repoDir = join(root, 'repo'); mkdirSync(repoDir, { recursive: true })
const argsLog = join(root, 'orca-args.log')
writeFileSync(fakeOrca, `#!/bin/bash
printf '%s\\n' "$@" >> '${argsLog}'
case "$2" in
  worker-start) echo '{"result":{"worker":{"id":"w1","terminalHandle":"term_t1"}}}' ;;
  gate-resolve) echo '{"result":{"gate":{"id":"gate_x1","status":"resolved"}}' ;;
  *) echo '{"result":{}}' ;;
esac
`)
chmodSync(fakeOrca, 0o755)
const env = { ...process.env, ORCA_BIN: fakeOrca, HOME: root,
  TEAM_EVENTS_LOG: join(root, 'events.jsonl'), TEAM_TASK_GATES_DIR: join(root, 'gates'), TEAM_REPO_ID: 'r1' }

const b64 = (s) => Buffer.from(s).toString('base64url')

// 1) worker-start --require-plan-approval: marker open theo worktree path + event
execFileSync(BIN, ['worker-start', '--task', 'task_9', '--require-plan-approval',
  '--name', 'smith-x', '--worktree', 'explicit:' + repoDir, '--repo', 'r1', '--run', 'run_1'], { env, encoding: 'utf8' })
const marker = JSON.parse(readFileSync(join(root, 'gates', b64(repoDir) + '.json'), 'utf8'))
if (!marker.planGateOpen || marker.taskId !== 'task_9') { console.error('marker sai'); process.exit(1) }
const ev1 = JSON.parse(readFileSync(join(root, 'events.jsonl'), 'utf8').trim().split('\n')[0])
if (ev1.kind !== 'plan.gate.open') { console.error('event 1 sai: ' + ev1.kind); process.exit(1) }
const ev2 = JSON.parse(readFileSync(join(root, 'events.jsonl'), 'utf8').trim().split('\n')[1])
if (ev2.kind !== 'worker.hired' || ev2.actor !== 'smith') { console.error('event 2: ' + ev2.kind); process.exit(1) }

// 2) gate-resolve --plan → marker đóng + plan.approved
execFileSync(BIN, ['gate-resolve', '--id', 'gate_x1', '--resolution', 'approved',
  '--plan', '--worktree', repoDir], { env, encoding: 'utf8' })
const m2 = JSON.parse(readFileSync(join(root, 'gates', b64(repoDir) + '.json'), 'utf8'))
if (m2.planGateOpen) { console.error('gate chưa đóng'); process.exit(1) }
const evs = readFileSync(join(root, 'events.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l))
if (!evs.some(e => e.kind === 'plan.approved')) { console.error('thiếu plan.approved'); process.exit(1) }

// 3) --auto-close: flag local — không lộ vào orchestration, state watcher ghi đúng
const argsBefore = readFileSync(argsLog, 'utf8')
execFileSync(BIN, ['worker-start', '--task', 'task_10', '--name', 'ache-x',
  '--worktree', 'explicit:' + repoDir, '--repo', 'r1', '--run', 'run_1', '--auto-close', '3600'],
  { env, encoding: 'utf8' })
const argsNew = readFileSync(argsLog, 'utf8').slice(argsBefore.length)
if (argsNew.includes('--auto-close') || argsNew.includes('--keep-open')) {
  console.error('flag local --auto-close/--keep-open lộ vào orchestration'); process.exit(1)
}
const acState = join(root, '.claude/chat/.auto-close/ache.json')
const st3 = JSON.parse(readFileSync(acState, 'utf8'))
if (st3.secs !== 3600 || st3.kept !== false || st3.pane !== 'term_t1' || st3.name !== 'ache') {
  console.error('auto-close state sai: ' + JSON.stringify(st3)); process.exit(1)
}

// 4) parser từ chối giá trị không phải số
let rejected = false
try {
  execFileSync(BIN, ['worker-start', '--name', 'bad-x', '--auto-close', 'abc',
    '--worktree', 'explicit:' + repoDir, '--repo', 'r1'], { env, encoding: 'utf8' })
} catch (e) { rejected = e.status === 2 }
if (!rejected) { console.error('--auto-close abc phải exit 2'); process.exit(1) }

// 5) keep <name> flip kept:true — watcher phải thoát không đóng gì
execFileSync(BIN, ['keep', 'ache'], { env, encoding: 'utf8' })
if (!JSON.parse(readFileSync(acState, 'utf8')).kept) { console.error('keep chưa flip kept'); process.exit(1) }

// 6) watcher end-to-end: thấy worker.done → chờ 1s → close + unregister + worker.cleaned
const regPath = join(root, '.claude/chat/.workers.json')
mkdirSync(dirname(regPath), { recursive: true })
writeFileSync(regPath, JSON.stringify({ term_c1: { name: 'clea', room: 'r1-x' } }))
const st6 = join(root, '.claude/chat/.auto-close/clea.json')
writeFileSync(st6, JSON.stringify({ pane: 'term_c1', name: 'clea', room: 'r1-x', repo: 'r1',
  run: '', task: '', secs: 1, kept: false, log: join(root, 'ac-clea.log') }))
appendFileSync(join(root, 'events.jsonl'), JSON.stringify({ kind: 'worker.done', actor: 'clea', data: {} }) + '\n')
execFileSync(BIN, ['auto-close-watch', st6], { env, encoding: 'utf8', timeout: 30000 })
const args6 = readFileSync(argsLog, 'utf8')
if (!args6.includes('close') || !args6.includes('term_c1')) { console.error('watcher chưa close pane'); process.exit(1) }
const reg6 = JSON.parse(readFileSync(regPath, 'utf8'))
if (reg6.term_c1) { console.error('watcher chưa xoá entry .workers.json'); process.exit(1) }
const cleaned = readFileSync(join(root, 'events.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l))
  .filter(e => e.kind === 'worker.cleaned')
if (cleaned.length !== 1 || cleaned[0].actor !== 'clea' || cleaned[0].data?.auto !== true) {
  console.error('worker.cleaned thiếu/sai: ' + JSON.stringify(cleaned)); process.exit(1)
}

console.log('PASS team-orch (T2)')

// 6) PROJECT CARD (wakii.yaml project:) — worktree có section → card đính sau
// --task đi orchestration; không có → task nguyên vẹn; registration giữ task sạch.
const taskOf = (chunk) => {
  const m = chunk.match(/--task\n([\s\S]*?)\n--/)
  return m && m[1]
}
const repoCard = join(root, 'repo-card'); mkdirSync(repoCard, { recursive: true })
writeFileSync(join(repoCard, 'wakii.yaml'), `# cấu hình project
project:
  name: demo-proj
  stack: Next.js "đậm" chất
  setup: pnpm install && pnpm db:generate
  verify: pnpm test
`)
const argsBeforeCard = readFileSync(argsLog, 'utf8')
execFileSync(BIN, ['worker-start', '--task', 'task_card', '--name', 'card-x',
  '--worktree', 'explicit:' + repoCard, '--repo', 'r1', '--run', 'run_1'], { env, encoding: 'utf8' })
const cardVal = taskOf(readFileSync(argsLog, 'utf8').slice(argsBeforeCard.length))
if (!cardVal || !cardVal.includes('[PROJECT CARD · wakii.yaml]')) {
  console.error('thiếu PROJECT CARD trong --task dispatch'); process.exit(1)
}
if (!cardVal.startsWith('task_card\n') || !cardVal.includes('- name=demo-proj')
    || !cardVal.includes('- setup=pnpm install && pnpm db:generate')
    || !cardVal.includes('- stack=Next.js "đậm" chất')) {
  console.error('card sai nội dung: ' + JSON.stringify(cardVal)); process.exit(1)
}
// registration task giữ SẠCH (không card) — check NGAY trước khi case kế đè key pane
const regCard = JSON.parse(readFileSync(join(root, '.claude/chat/.workers.json'), 'utf8'))
if (!Object.values(regCard).some((e) => e && e.task === 'task_card')) {
  console.error('registration task_card phải KHÔNG chứa card'); process.exit(1)
}
// không có wakii.yaml → task nguyên vẹn
const argsBefore6 = readFileSync(argsLog, 'utf8')
execFileSync(BIN, ['worker-start', '--task', 'task_plain', '--name', 'plain-x',
  '--worktree', 'explicit:' + repoDir, '--repo', 'r1', '--run', 'run_1'], { env, encoding: 'utf8' })
const plainVal = taskOf(readFileSync(argsLog, 'utf8').slice(argsBefore6.length))
if (plainVal !== 'task_plain') {
  console.error('task phải nguyên vẹn khi không có wakii.yaml: ' + JSON.stringify(plainVal)); process.exit(1)
}
console.log('team-orch tests: PASS (kể cả PROJECT CARD)')
