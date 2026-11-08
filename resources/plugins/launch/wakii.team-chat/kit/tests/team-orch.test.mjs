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
case "$1" in
  orchestration)
    cmd="$2"; has_term=0; prev=""
    for a in "$@"; do [ "$prev" = "--terminal" ] && has_term=1; prev="$a"; done
    case "$cmd" in
      worker-start)
        [ "$has_term" -eq 1 ] && exit 1  # mô phỏng orchestration từ chối pane split
        echo '{"result":{"worker":{"id":"w1","terminalHandle":"term_t1"}}}' ;;
      worker-release) echo '{"result":{"release":{"ok":true}}}' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  terminal)
    case "$2" in
      list) echo '{"result":{"terminals":[{"handle":"term_cap","tabId":"tab1","leafId":"l1"},{"handle":"term_b","tabId":"tab9","leafId":"l9"}]}}' ;;
      split) echo '{"result":{"split":{"handle":"term_t2"}}}' ;;
      read) echo 'Claude Code ready' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  worktree) echo '{"result":{"worktrees":[]}}' ;;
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

// 7) auto mark-finish (A, 08/11): dispatch trong state → worker-release TRƯỚC close
writeFileSync(regPath, JSON.stringify({ term_d1: { name: 'disp', room: 'r1-x', dispatch: 'ctx_abcdef1234' } }))
const st7 = join(root, '.claude/chat/.auto-close/disp.json')
writeFileSync(st7, JSON.stringify({ pane: 'term_d1', name: 'disp', room: 'r1-x', repo: 'r1',
  run: '', task: '', dispatch: 'ctx_abcdef1234', secs: 1, kept: false, log: join(root, 'ac-disp.log') }))
appendFileSync(join(root, 'events.jsonl'), JSON.stringify({ kind: 'worker.done', actor: 'disp', data: {} }) + '\n')
execFileSync(BIN, ['auto-close-watch', st7], { env, encoding: 'utf8', timeout: 30000 })
const lines7 = readFileSync(argsLog, 'utf8').split('\n')
const rel = lines7.findIndex((l) => l === 'worker-release')
const relDisp = lines7.findIndex((l) => l === 'ctx_abcdef1234')
const clo7 = lines7.indexOf('close', rel) // argsLog cộng dồn — close của watcher này nằm sau rel
const cloPane = lines7.indexOf('term_d1', clo7)
if (rel < 0 || relDisp < 0) { console.error('watcher chưa gọi worker-release --dispatch'); process.exit(1) }
if (clo7 < 0 || cloPane < 0) { console.error('watcher chưa close pane mark-finish'); process.exit(1) }
if (rel > clo7) { console.error('worker-release phải TRƯỚC terminal close'); process.exit(1) }
if (JSON.parse(readFileSync(regPath, 'utf8')).term_d1) {
  console.error('watcher chưa xoá entry .workers.json sau mark-finish'); process.exit(1)
}

// 8) cleanup room-scoped (B, 08/11): chỉ đụng entries room caller; room khác còn sống → cảnh báo
writeFileSync(regPath, JSON.stringify({
  term_a: { name: 'devone', room: 'devx', worktree: repoDir, at: 1 },
  term_b: { name: 'raiw', room: 'raix', worktree: repoDir, at: 2 },
}))
const out8 = execFileSync(BIN, ['cleanup', '--worktree', repoDir],
  { env: { ...env, ORCA_AGENT_PANE: 'term_a' }, encoding: 'utf8' })
const reg8 = JSON.parse(readFileSync(regPath, 'utf8'))
if (reg8.term_a) { console.error('cleanup chưa unregister pane room mình'); process.exit(1) }
if (!reg8.term_b) { console.error('cleanup XOÁ NHẦM pane room khác (raix)'); process.exit(1) }
if (!out8.includes('room #raix đang giữ 1 pane')) {
  console.error('thiếu cảnh báo room khác còn giữ pane: ' + out8); process.exit(1)
}
const args8 = readFileSync(argsLog, 'utf8').split('\n')
const closeIdx8 = args8.findIndex((l, i) => l === 'close' && args8.slice(i, i + 4).includes('term_a'))
if (closeIdx8 < 0) { console.error('cleanup chưa close pane room mình'); process.exit(1) }
if (args8.some((l, i) => l === 'close' && args8.slice(i, i + 4).includes('term_b'))) {
  console.error('cleanup đụng terminal room khác'); process.exit(1)
}

// 9) seat fallback (D, Wakii duyệt 08/11): orchestration từ chối pane split →
// giữ ghế grid: register + brief send vào pane, KHÔNG rớt tab rời
writeFileSync(regPath, JSON.stringify({
  term_cap: { name: 'captain', room: 'fbx', worktree: repoDir, at: 0 },
}))
execFileSync(BIN, ['worker-start', '--task', 'task_fb', '--name', 'fallback-x',
  '--room', 'fbx', '--worktree', 'explicit:' + repoDir, '--repo', 'r1', '--run', 'run_1',
  '--auto-close', '3600'], { env, encoding: 'utf8' })
const reg9 = JSON.parse(readFileSync(regPath, 'utf8'))
if (!reg9.term_t2) { console.error('fallback chưa đăng ký pane split vào ghế grid'); process.exit(1) }
if (reg9.term_t2.room !== 'fbx' || reg9.term_t2.dispatch !== '') {
  console.error('fallback registration sai: ' + JSON.stringify(reg9.term_t2)); process.exit(1)
}
const args9 = readFileSync(argsLog, 'utf8').split('\n')
const sendIdx = args9.findIndex((l) => l === 'send')
if (sendIdx < 0 || args9[sendIdx + 1] !== '--terminal' || args9[sendIdx + 2] !== 'term_t2') {
  console.error('fallback chưa gửi brief vào pane grid'); process.exit(1)
}
if (args9.some((l, i) => l === 'close' && args9.slice(i, i + 4).includes('term_t2'))) {
  console.error('fallback không được đóng pane split'); process.exit(1)
}
const st9 = JSON.parse(readFileSync(join(root, '.claude/chat/.auto-close/fallback.json'), 'utf8'))
if (st9.pane !== 'term_t2' || st9.dispatch !== '' || st9.secs !== 3600) {
  console.error('auto-close state fallback sai: ' + JSON.stringify(st9)); process.exit(1)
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
