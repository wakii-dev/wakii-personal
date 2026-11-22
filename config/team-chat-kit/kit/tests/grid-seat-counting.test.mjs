#!/usr/bin/env node
// A+B (CEO duyệt 13/11) — pane worker không tự đóng + grid-full giả:
// 1) cleanup-workers: sau release dispatch settled + terminalState=retained →
//    ĐÓNG pane thật qua `orca terminal close`; KHÔNG đụng pane captain/live.
// 2) Seat counting (team-worker-split + team-orch SEAT_CFG): ghế chỉ bị chiếm
//    bởi dispatch liveness=live — pane retained idle không tính, spawn không
//    từ chối oan; grid thật sự đầy (toàn live) vẫn từ chối fail-loud.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ORCH = join(HERE, '..', 'bin', 'team-orch')
const SPLIT = join(HERE, '..', 'bin', 'team-worker-split')
const root = mkdtempSync(join(tmpdir(), 't-seat-'))
// bugfix 14/11 (test leak watcher): watcher nền phải chết theo test —
// env cap auto-close-watch + sweep pkill mọi process còn tham chiếu tmpdir này khi exit.
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })

// Fake orca đọc kịch bản từ thư mục $SCEN (worker-list.txt, terminals.json)
const fakeOrca = join(root, 'orca')
const mkOrca = (scen) => `#!/bin/bash
SCEN='${scen}'
printf '%s\\n' "$@" >> '${argsLog}'
case "$1" in
  orchestration)
    case "$2" in
      worker-list) cat "$SCEN/worker-list.txt" ;;
      worker-release) echo '{"result":{"release":{"ok":true}}}' ;;
      worker-start) echo '{"result":{"worker":{"id":"w1","terminalHandle":"term_new"}}}' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  terminal)
    case "$2" in
      list) cat "$SCEN/terminals.json" ;;
      split) echo '{"result":{"split":{"handle":"term_new"}}}' ;;
      read) echo 'Claude Code ready' ;;
      rename) echo '{"result":{}}' ;;
      send) echo '{"result":{}}' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  worktree) echo '{"result":{"worktrees":[]}}' ;;
  *) echo '{"result":{}}' ;;
esac
`
const argsLog = join(root, 'orca-args.log')
writeFileSync(fakeOrca, mkOrca(join(root, 'scen'))) // sẽ bị ghi đè theo scenario
chmodSync(fakeOrca, 0o755)

const appDataDir = join(root, 'appdata'); mkdirSync(join(appDataDir, 'team-chat'), { recursive: true })
const env = { ...process.env, ORCA_BIN: fakeOrca, WAKII_CLAUDE_HOME: root, ORCA_APP_DATA: appDataDir,
  TEAM_AUTO_CLOSE_WATCH_MAX_RUNTIME: '3' }
const dbPath = join(appDataDir, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const appDb = new DatabaseSync(dbPath)
const seedWorker = (pane, name, room, extra = {}) => {
  appDb.prepare('INSERT INTO workers (pane, name, room, worktree, dispatch, hired_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(pane, name, room, extra.worktree ?? '', extra.dispatch ?? '', extra.at ?? Date.now())
}
mkdirSync(join(root, 'chat'), { recursive: true })
const setRoster = (n) => writeFileSync(join(root, 'chat', 'roster.json'), JSON.stringify({ concurrency: n }))

const lines = () => readFileSync(argsLog, 'utf8').split('\n')
const die = (m) => { console.error(m); process.exit(1) }
const closeCalled = (pane) => lines().some((l, i) => l === 'close' && lines().slice(i, i + 3).includes(pane))

// ---- Kịch bản chung: tab captain có 3 pane worker retained (đã settle) + 1 live
const scen = join(root, 'scen'); mkdirSync(scen, { recursive: true })
const dispatchLine = (id, st, liv, term, ts) =>
  `dispatchId=${id} taskId=${id.replace('ctx_', 't_')} state=${st} liveness=${liv} terminal=${term} terminalState=${ts} host=local`
writeFileSync(join(scen, 'worker-list.txt'), [
  'scope.source=all nextCursor=none warnings="Showing 5 of 5 Dispatches"',
  dispatchLine('ctx_a', 'succeeded', 'unverifiable', 'term_r1', 'retained'),
  dispatchLine('ctx_b', 'failed', 'exited', 'term_r2', 'retained'),
  dispatchLine('ctx_c', 'succeeded', 'unverifiable', 'term_r3', 'retained'),
  dispatchLine('ctx_d', 'ready', 'live', 'term_lv', 'retained'),
  dispatchLine('ctx_e', 'succeeded', 'live', 'term_lv2', 'retained'),
].join('\n'))
writeFileSync(join(scen, 'terminals.json'), JSON.stringify({ result: { terminals: [
  { handle: 'term_cap', tabId: 'tab1', leafId: 'l0' },
  { handle: 'term_r1', tabId: 'tab1', leafId: 'l1' },
  { handle: 'term_r2', tabId: 'tab1', leafId: 'l2' },
  { handle: 'term_r3', tabId: 'tab1', leafId: 'l3' },
  { handle: 'term_lv', tabId: 'tab1', leafId: 'l4' },
  { handle: 'term_lv2', tabId: 'tab1', leafId: 'l5' },
] } }))
seedWorker('term_cap', 'captain', 'fbx')
for (const [i, p] of ['term_r1', 'term_r2', 'term_r3'].entries()) seedWorker(p, `w${i + 1}`, 'fbx')

// ---- 1) cleanup-workers (không dry-run): release 3 settled + đóng đúng 3 pane retained
execFileSync(ORCH, ['cleanup-workers'], { env, encoding: 'utf8' })
for (const d of ['ctx_a', 'ctx_b', 'ctx_c']) {
  if (!lines().some((l, i) => l === 'worker-release' && lines()[i + 1] === '--dispatch' && lines()[i + 2] === d)) {
    die(`cleanup-workers chưa release dispatch settled ${d}`)
  }
}
for (const p of ['term_r1', 'term_r2', 'term_r3']) {
  if (!closeCalled(p)) die(`cleanup-workers chưa đóng pane retained ${p}`)
}
if (closeCalled('term_lv')) die('cleanup-workers ĐỤNG pane dispatch live (term_lv)')
if (closeCalled('term_cap')) die('cleanup-workers ĐỤNG pane captain (term_cap)')
if (lines().some((l, i) => l === 'worker-release' && lines()[i + 2] === 'ctx_d')) {
  die('cleanup-workers release dispatch live (ctx_d) — phải giữ')
}
if (lines().some((l, i) => l === 'worker-release' && lines()[i + 2] === 'ctx_e')) {
  die('cleanup-workers release dispatch succeeded nhưng liveness=live (ctx_e) — phải giữ')
}
if (closeCalled('term_lv2')) die('cleanup-workers đóng pane dispatch liveness=live (term_lv2)')

// ---- 2) cleanup-workers --dry-run: mặc định chỉ in kế hoạch, không đụng gì
const before = lines().length
const dryStd = execFileSync(ORCH, ['cleanup-workers', '--dry-run'], { env, encoding: 'utf8' })
if (lines().slice(before).some((l) => l === 'worker-release' || l === 'close')) {
  die('cleanup-workers --dry-run vẫn mutate')
}
if (!dryStd.includes('[dry-run]')) die('dry-run thiếu nhãn [dry-run]')
if (!dryStd.includes('term_r1') || !dryStd.includes('ctx_a')) die('dry-run thiếu kế hoạch release + đóng pane')

// ---- 3) team-worker-split: 3 pane retained chiếm ghế ảo — spawn phải THÀNH CÔNG
// (RED trước fix: cnt=3 ≥ cap=3 → FULL từ chối oan)
setRoster(3)
writeFileSync(fakeOrca, mkOrca(scen)); chmodSync(fakeOrca, 0o755)
const before3 = lines().length
execFileSync(SPLIT, ['--room', 'fbx', '--name', 'wnew'], { env, encoding: 'utf8' })
const out3 = lines().slice(before3)
if (!out3.some((l) => l === 'split')) die('team-worker-split từ chối spawn dù chỉ còn pane retained (grid-full giả)')
if (!out3.some((l, i) => l === 'register' || out3.slice(i, i + 2).includes('term_new'))) {
  if (!out3.includes('term_new')) die('split không trả pane term_new')
}

// ---- 4) team-worker-split: grid thật sự đầy (toàn live) → vẫn từ chối fail-loud
const scenFull = join(root, 'scen-full'); mkdirSync(scenFull, { recursive: true })
const cap6 = { result: { terminals: [{ handle: 'term_cap', tabId: 'tab1', leafId: 'l0' }] } }
const wlFull = ['scope.source=all']
for (let i = 1; i <= 5; i++) {
  cap6.result.terminals.push({ handle: `term_l${i}`, tabId: 'tab1', leafId: `lf${i}` })
  seedWorker(`term_l${i}`, `lw${i}`, 'fbx', { at: Date.now() + i })
  wlFull.push(dispatchLine(`ctx_l${i}`, 'ready', 'live', `term_l${i}`, 'retained'))
}
writeFileSync(join(scenFull, 'worker-list.txt'), wlFull.join('\n'))
writeFileSync(join(scenFull, 'terminals.json'), JSON.stringify(cap6))
writeFileSync(fakeOrca, mkOrca(scenFull)); chmodSync(fakeOrca, 0o755)
let refused = false
try { execFileSync(SPLIT, ['--room', 'fbx', '--name', 'wfull'], { env, encoding: 'utf8' }) }
catch (e) { refused = e.status === 4 }
if (!refused) die('grid thật sự đầy (6 live) mà team-worker-split vẫn cho spawn — phải từ chối exit 4')

// ---- 5) team-orch worker-start grid: 5 pane retained + captain → split ghế 2, KHÔNG "grid đầy 6"
// (RED trước fix: seats=6 vật lý → FULL exit 4)
const scenGrid = join(root, 'scen-grid'); mkdirSync(scenGrid, { recursive: true })
const gridTerms = { result: { terminals: [{ handle: 'term_cap', tabId: 'tab1', leafId: 'g0' }] } }
const wlGrid = ['scope.source=all']
for (let i = 1; i <= 5; i++) {
  gridTerms.result.terminals.push({ handle: `term_g${i}`, tabId: 'tab1', leafId: `gf${i}` })
  seedWorker(`term_g${i}`, `gw${i}`, 'fbx', { at: Date.now() + 100 + i })
  wlGrid.push(dispatchLine(`ctx_g${i}`, 'succeeded', 'unverifiable', `term_g${i}`, 'retained'))
}
writeFileSync(join(scenGrid, 'worker-list.txt'), wlGrid.join('\n'))
writeFileSync(join(scenGrid, 'terminals.json'), JSON.stringify(gridTerms))
writeFileSync(fakeOrca, mkOrca(scenGrid)); chmodSync(fakeOrca, 0o755)
const repoDir = join(root, 'repo'); mkdirSync(repoDir, { recursive: true })
const envG = { ...env, TEAM_TASK_GATES_DIR: join(root, 'gates2'), TEAM_REPO_ID: 'r1', HOME: root }
execFileSync(ORCH, ['worker-start', '--task', 'task_seat', '--name', 'gridw-x', '--room', 'fbx',
  '--worktree', 'explicit:' + repoDir, '--repo', 'r1'], { env: envG, encoding: 'utf8' })
if (!lines().some((l) => l === 'split')) die('team-orch worker-start từ chối grid dù toàn pane retained (FULL oan)')
if (!lines().includes('term_new')) die('team-orch worker-start không split ra pane mới')

console.log('PASS grid-seat-counting (cleanup-workers đóng pane retained + seat counting theo dispatch liveness)')
