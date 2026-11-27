#!/usr/bin/env node
// ACK-guard spawn nền + idle-stale detector (CEO duyệt 14/11):
//  1) ack-watch: không ACK trong room sau timeout → tin ⚠️ đúng 1 lần.
//  2) worker-start --background → tự bật ack-watch (room từ --room/pane).
//  3) cleanup-workers: dispatch ready/in_progress + tail prompt trống → liệt kê
//     idle-stale REPORT-only; guard pane captain + tin room <10 phút loại.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const KIT = dirname(fileURLToPath(import.meta.url))
const BIN = join(KIT, '..', 'bin', 'team-orch')
const IDLE_LIB = join(KIT, '..', 'lib', 'idle-stale.mjs')
const root = mkdtempSync(join(tmpdir(), 't-ackguard-'))
// bugfix 14/11 (test leak watcher): watcher nền phải chết theo test —
// env cap auto-close-watch/ack-watch + sweep pkill mọi process còn tham chiếu tmpdir này khi exit.
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })
const fakeOrca = join(root, 'orca'); const repoDir = join(root, 'repo'); mkdirSync(repoDir, { recursive: true })
const argsLog = join(root, 'orca-args.log')
const tailsDir = join(root, 'tails'); mkdirSync(tailsDir, { recursive: true })
const dispatchFile = join(root, 'dispatch-lines.txt')
writeFileSync(fakeOrca, `#!/bin/bash
printf '%s\\n' "$@" >> '${argsLog}'
case "$1" in
  orchestration)
    case "$2" in
      worker-start) echo '{"result":{"worker":{"id":"w1","terminalHandle":"term_new1"}}}' ;;
      worker-list) cat '${dispatchFile}' 2>/dev/null || true ;;
      worker-release) echo '{"result":{"release":{"ok":true}}}' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  terminal)
    case "$2" in
      read)
        shift 2
        t=""
        prev=""
        for a in "$@"; do [ "$prev" = "--terminal" ] && t="$a"; prev="$a"; done
        [ -f '${tailsDir}'/"$t" ] && cat '${tailsDir}'/"$t" || echo 'some tool output running'
        ;;
      list) echo '{"result":{"terminals":[{"handle":"term_cap","tabId":"tab1"},{"handle":"term_idle","tabId":"tab2"},{"handle":"term_live","tabId":"tab3"}]}}' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  worktree) echo '{"result":{"worktrees":[]}}' ;;
  *) echo '{"result":{}}' ;;
esac
`)
chmodSync(fakeOrca, 0o755)

const appDataDir = join(root, 'appdata'); mkdirSync(join(appDataDir, 'team-chat'), { recursive: true })
const env = { ...process.env, ORCA_BIN: fakeOrca, HOME: root,
  TEAM_TASK_GATES_DIR: join(root, 'gates'), TEAM_REPO_ID: 'r1',
  ORCA_APP_DATA: appDataDir, TEAM_ACK_GUARD_TIMEOUT: '2', TEAM_ACK_POLL: '1',
  TEAM_AUTO_CLOSE_WATCH_MAX_RUNTIME: '3', TEAM_ACK_WATCH_MAX_RUNTIME: '10' }
const dbPath = join(appDataDir, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
const insRoom = db.prepare('INSERT INTO rooms (id, status, created_at) VALUES (?, ?, ?)')
insRoom.run('orca', 'open', Date.now())
insRoom.run('broom', 'open', Date.now())
const seedWorker = (pane, name, room, extra = {}) =>
  db.prepare('INSERT INTO workers (pane, name, room, worktree, dispatch) VALUES (?, ?, ?, ?, ?)')
    .run(pane, name, room, extra.wt ?? '', extra.dispatch ?? '')
const seedMsg = (room, sender, text, ts) =>
  db.prepare('INSERT INTO messages (room, sender, role, payload, ts) VALUES (?, ?, ?, ?, ?)')
    .run(room, sender, 'worker', text, ts)
const msgs = () => db.prepare('SELECT room, sender, role, payload FROM messages ORDER BY id').all()
  .map((m) => { try { return { ...m, text: JSON.parse(m.payload).text ?? m.payload } } catch { return { ...m, text: m.payload } } })
const noAck = (room) => msgs().filter((m) => m.room === room && m.sender === 'system' && /KHÔNG ACK/.test(m.text))

const IDLE_TAIL = ' he  ██ 9 k    :57\n─────\n❯\n─────\n  ⏵⏵ bypass permissions on\n'
const now = () => Date.now()

// ── 1) lib/idle-stale: tail prompt trống nhận diện đúng ──
const lib = await import(IDLE_LIB)
if (lib.isIdlePromptTail(IDLE_TAIL) !== true) { console.error('idle-stale: tail ❯/⏵⏵ phải là idle'); process.exit(1) }
if (lib.isIdlePromptTail('❯\n') !== true) { console.error('idle-stale: bare ❯ cuối phải là idle'); process.exit(1) }
if (lib.isIdlePromptTail('⏵⏵\n') !== true) { console.error('idle-stale: bare ⏵⏵ cuối phải là idle'); process.exit(1) }
if (lib.isIdlePromptTail('') !== false) { console.error('idle-stale: buffer rỗng không phải idle-prompt'); process.exit(1) }
if (lib.isIdlePromptTail('❯ git status\nOn branch main\n') !== false) { console.error('idle-stale: prompt có lệnh gõ không phải idle'); process.exit(1) }
if (lib.isIdlePromptTail('⏺ Reading file src/x.ts\n  ⎿ Done (2s)\n') !== false) { console.error('idle-stale: worker đang chạy tool không phải idle'); process.exit(1) }

// ── 2) ack-watch: worker KHÔNG ACK → ⚠️ đúng 1 lần ──
execFileSync(BIN, ['ack-watch', '--name', 'smith', '--room', 'orca', '--since', String(now() - 60_000)],
  { env, encoding: 'utf8' })
const warn1 = noAck('orca')
if (warn1.length !== 1) { console.error('ack-watch không-ACK: phải đúng 1 tin ⚠️, got ' + warn1.length); process.exit(1) }
if (!/smith/.test(warn1[0].text) || !/respawn/.test(warn1[0].text)) {
  console.error('ack-watch không-ACK: tin phải nêu tên + gợi ý respawn: ' + warn1[0].text); process.exit(1)
}
if (warn1[0].role !== 'system') { console.error('ack-watch ⚠️ phải role system'); process.exit(1) }

// ── 3) ack-watch: worker ĐÃ ACK trong window → không ⚠️ ──
seedMsg('orca', 'mason', 'ACK task_x', now() - 5_000)
execFileSync(BIN, ['ack-watch', '--name', 'mason', '--room', 'orca', '--since', String(now() - 60_000)],
  { env, encoding: 'utf8' })
if (noAck('orca').length !== 1) { console.error('ack-watch đã-ACK: không được post thêm ⚠️'); process.exit(1) }

// ── 4) worker-start --background: ack-watch tự bật, ⚠️ về đúng room --room ──
execFileSync(BIN, ['worker-start', '--background', '--task', 'task_bg', '--name', 'smithy-x',
  '--worktree', 'explicit:' + repoDir, '--repo', 'r1', '--run', 'run_1', '--room', 'broom'],
  { env, encoding: 'utf8' })
let warnBg = []
for (let i = 0; i < 50; i++) {  // đợi watcher nền detached (timeout 2s + poll 1s + spawn trong)
  await new Promise((r) => setTimeout(r, 500))
  warnBg = noAck('broom')
  if (warnBg.length >= 1) break
}
if (warnBg.length !== 1) { console.error('spawn nền: ⚠️ phải về room broom đúng 1 lần, got ' + warnBg.length); process.exit(1) }
if (!/smithy/.test(warnBg[0].text)) { console.error('spawn nền: ⚠️ phải nêu tên worker smithy'); process.exit(1) }

// ── 5) cleanup-workers dry-run: dispatch ready + tail idle → liệt kê idle-stale ──
seedWorker('term_cap', 'captain', 'r1')
seedWorker('term_idle', 'smith', 'r1', { dispatch: 'ctx_a' })
seedWorker('term_live', 'mason', 'r1', { dispatch: 'ctx_b' })
writeFileSync(join(tailsDir, 'term_idle'), IDLE_TAIL)
writeFileSync(join(tailsDir, 'term_live'), IDLE_TAIL)
writeFileSync(dispatchFile, [
  'dispatchId=ctx_a taskId=t1 state=ready outcome=in_progress liveness=live terminal=term_idle terminalState=retained',
  'dispatchId=ctx_b taskId=t2 state=ready liveness=unverifiable terminal=term_live terminalState=retained',
  'dispatchId=ctx_c taskId=t3 state=succeeded liveness=unverifiable terminal=term_live terminalState=retained',
  '',
].join('\n'))
const outDry = execFileSync(BIN, ['cleanup-workers', '--dry-run'], { env, encoding: 'utf8' })
if (!/ctx_a/.test(outDry) || !/idle-stale/.test(outDry)) {
  console.error('cleanup dry-run: ctx_a phải được liệt kê idle-stale:\n' + outDry); process.exit(1)
}
if (!/ctx_b/.test(outDry)) { console.error('cleanup dry-run: ctx_b (live nhưng không có tin gần, tail idle) phải được liệt kê:\n' + outDry); process.exit(1) }
if (/ctx_c.*idle-stale/.test(outDry)) { console.error('cleanup dry-run: dispatch settled ctx_c không được liệt kê'); process.exit(1) }
if (!/không làm việc/.test(outDry)) { console.error('cleanup dry-run: mục idle-stale phải có lý do "không làm việc"'); process.exit(1) }

// ── 6) guard: pane captain + tin room gần (<10 phút) → không liệt kê ──
// term_idle đăng ký là captain trong room khác (REG name captain) → loại
const capDb = new DatabaseSync(dbPath)
capDb.prepare('UPDATE workers SET name = ? WHERE pane = ?').run('captain', 'term_idle')
const outCap = execFileSync(BIN, ['cleanup-workers', '--dry-run'], { env, encoding: 'utf8' })
if (/ctx_a.*idle-stale/.test(outCap)) { console.error('guard: pane captain không được liệt kê idle-stale'); process.exit(1) }
if (!/ctx_b.*idle-stale|ctx_b/.test(outCap)) { console.error('guard captain: ctx_b vẫn phải được liệt kê:\n' + outCap); process.exit(1) }
// trả smith lại cho test 7
capDb.prepare('UPDATE workers SET name = ? WHERE pane = ?').run('smith', 'term_idle')

// liveness=live + worker có tin room gần (<10 phút) → loại
seedMsg('orca', 'smith', 'đang làm, 2 phút nữa xong', now() - 120_000)
const outRecent = execFileSync(BIN, ['cleanup-workers', '--dry-run'], { env, encoding: 'utf8' })
if (/ctx_a.*idle-stale/.test(outRecent)) { console.error('guard: dispatch live có tin room <10 phút không được liệt kê idle-stale'); process.exit(1) }
if (!/ctx_b/.test(outRecent)) { console.error('guard tin-gần: ctx_b (không có tin gần) vẫn phải liệt kê:\n' + outRecent); process.exit(1) }

// tin cũ (15 phút) → hết hiệu lực guard, ctx_a quay lại được liệt kê
const oldDb = new DatabaseSync(dbPath)
oldDb.prepare('UPDATE messages SET ts = ? WHERE sender = ?').run(now() - 15 * 60_000, 'smith')
const outOld = execFileSync(BIN, ['cleanup-workers', '--dry-run'], { env, encoding: 'utf8' })
if (!/ctx_a/.test(outOld)) { console.error('guard tin-cũ: tin 15 phút hết hiệu lực — ctx_a phải được liệt kê lại:\n' + outOld); process.exit(1) }

// ── 7) chế độ thật: idle-stale chỉ REPORT — KHÔNG close pane idle ──
const argsBefore = readFileSync(argsLog, 'utf8')
execFileSync(BIN, ['cleanup-workers'], { env, encoding: 'utf8' })
const realOut = readFileSync(argsLog, 'utf8').slice(argsBefore.length)
if (/close\n--terminal\nterm_idle/.test(realOut)) {
  console.error('chế độ thật: KHÔNG được close pane idle-stale (chỉ REPORT — captain quyết)\n' + realOut); process.exit(1)
}

// ── 8) ack-guard auto-respawn: không ACK → abandon dispatch + close pane + spawn lại cùng spec ──
// Ngân sách respawn tối đa TEAM_ACK_MAX_RESPAWN=1 → respawn đúng 1 lần rồi BLOCKED.
const envR = { ...env, TEAM_ACK_MAX_RESPAWN: '1' }
seedWorker('term_r2', 'smith2', 'orca', { dispatch: 'ctx_r2' })
const specFile = join(root, 'respawn-spec.txt')
writeFileSync(specFile, [
  '--task', 'task_r9', '--name', 'smith2', '--worktree', 'explicit:' + repoDir,
  '--repo', 'r1', '--room', 'orca',
].join('\n') + '\n')
const argsBeforeR = readFileSync(argsLog, 'utf8')
execFileSync(BIN, ['ack-watch', '--name', 'smith2', '--room', 'orca',
  '--since', String(now() - 60_000), '--respawn-spec', specFile], { env: envR, encoding: 'utf8' })
const respawnActs = () => readFileSync(argsLog, 'utf8').slice(argsBeforeR.length)
let sawRespawn = false
for (let i = 0; i < 40; i++) {
  const d = respawnActs()
  if (/orchestration\nworker-abandon\n--dispatch\nctx_r2/.test(d)
    && /terminal\nclose\n--terminal\nterm_r2/.test(d)
    && /worker-start\n--task\ntask_r9/.test(d)) { sawRespawn = true; break }
  await new Promise((r) => setTimeout(r, 500))
}
if (!sawRespawn) {
  console.error('auto-respawn: phải abandon ctx_r2 + close term_r2 + spawn lại task_r9:\n' + respawnActs()); process.exit(1)
}
const respawnMsgs = msgs().filter((m) => m.room === 'orca' && m.sender === 'system' && /respawn \d\/\d/.test(m.text))
if (respawnMsgs.length < 1 || !/smith2/.test(respawnMsgs[0].text)) {
  console.error('auto-respawn: phải post tin 🔁 respawn nêu tên smith2'); process.exit(1)
}
// vòng lặp: worker respawn lại không ACK → hết ngân sách (MAX=1) → 🚫 BLOCKED, không spawn thêm
let sawBlocked = false
for (let i = 0; i < 40; i++) {
  if (msgs().some((m) => m.room === 'orca' && m.sender === 'system' && /BLOCKED/.test(m.text) && /smith2/.test(m.text))) { sawBlocked = true; break }
  await new Promise((r) => setTimeout(r, 500))
}
if (!sawBlocked) { console.error('auto-respawn: hết ngân sách phải post tin 🚫 BLOCKED nêu tên smith2'); process.exit(1) }
const bgStarts = respawnActs().split('worker-start\n--task\ntask_r9').length - 1
if (bgStarts !== 1) { console.error('auto-respawn: BLOCKED rồi phải DỪNG — spawn lại task_r9 đúng 1 lần, got ' + bgStarts); process.exit(1) }

console.log('team-orch ack-guard + idle-stale tests: PASS')
