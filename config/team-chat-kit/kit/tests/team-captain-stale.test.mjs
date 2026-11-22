#!/usr/bin/env node
// replace-on-stale captain (CEO duyệt 14/11 — Tier 2 ACK-guard nhiệm vụ 2):
//  1) captain alive + --autonomy nhưng buffer KHÔNG có AUTONOMY MODE (contract cũ)
//     → kill pane + spawn lại với brief MỚI có AUTONOMY MODE.
//  2) captain alive + buffer ĐÃ có AUTONOMY MODE → không đụng gì.
//  3) captain alive, KHÔNG --autonomy → hành vi cũ (không làm gì).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const KIT = dirname(fileURLToPath(import.meta.url))
const SPAWN_BIN = join(KIT, '..', 'bin', 'team-captain-spawn')
const root = mkdtempSync(join(tmpdir(), 't-capstale-'))
const fakeOrca = join(root, 'orca')
const argsLog = join(root, 'orca-args.log')
const bufferFile = join(root, 'buffer.txt')  // nội dung buffer pane captain — test đổi khi cần
writeFileSync(fakeOrca, `#!/bin/bash
printf '%s\\n' "$@" >> '${argsLog}'
case "$1" in
  terminal)
    case "$2" in
      list) echo '{"result":{"terminals":[{"handle":"term_cap","tabId":"t1"},{"handle":"term_new","tabId":"t2"}]}}' ;;
      read)
        t=""
        prev=""
        for a in "$@"; do [ "$prev" = "--terminal" ] && t="$a"; prev="$a"; done
        if [ "$t" = "term_new" ]; then echo '✻ Claude Code ready'; cat '${bufferFile}'; else cat '${bufferFile}'; fi ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  agent)
    case "$2" in
      launch) echo '{"result":{"terminal":{"handle":"term_new"}}}' ;;
      *) echo '{"result":{}}' ;;
    esac ;;
  *) echo '{"result":{}}' ;;
esac
`)
chmodSync(fakeOrca, 0o755)

const appDataDir = join(root, 'appdata'); mkdirSync(join(appDataDir, 'team-chat'), { recursive: true })
const env = { ...process.env, ORCA_BIN: fakeOrca, HOME: root, ORCA_APP_DATA: appDataDir,
  WAKII_CLAUDE_HOME: root }
const dbPath = join(appDataDir, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
db.prepare('INSERT INTO rooms (id, status, created_at) VALUES (?, ?, ?)').run('orca', 'open', Date.now())
db.prepare('INSERT INTO workers (pane, name, room, worktree, dispatch) VALUES (?, ?, ?, ?, ?)')
  .run('term_cap', 'captain', 'orca', '', '')
const args = () => readFileSync(argsLog, 'utf8')

const runSpawn = (...extra) => execFileSync(SPAWN_BIN, ['--room', 'orca', ...extra], { env, encoding: 'utf8' })

// ── 1) alive + --autonomy + buffer contract cũ → kill + spawn lại brief có AUTONOMY MODE ──
writeFileSync(bufferFile, 'Bạn là CAPTAIN trực room #orca… xong nằm chờ lệnh Wakii qua router.')
const out1 = runSpawn('--autonomy')
if (!/replace-on-stale|contract cũ/.test(out1)) {
  console.error('replace-on-stale: alive contract cũ phải báo replace:\n' + out1); process.exit(1)
}
let d = args()
if (!/terminal\nclose\n--terminal\nterm_cap/.test(d)) {
  console.error('replace-on-stale: phải close pane captain cũ term_cap:\n' + d); process.exit(1)
}
if (!/agent\nlaunch/.test(d)) { console.error('replace-on-stale: phải spawn captain mới (agent launch):\n' + d); process.exit(1) }
if (!/AUTONOMY MODE/.test(d)) {
  console.error('replace-on-stale: brief gửi vào pane mới phải có AUTONOMY MODE:\n' + d.slice(-2000)); process.exit(1)
}

// ── 2) alive + --autonomy + buffer ĐÃ có AUTONOMY MODE → không đụng gì ──
writeFileSync(argsLog, '')
writeFileSync(bufferFile, '…brief…\nAUTONOMY MODE: room có tickets queued — xử lý NGAY…')
const out2 = runSpawn('--autonomy')
if (!/ĐÃ online/.test(out2)) { console.error('autonomy-fresh: captain đã có AUTONOMY MODE phải bỏ qua:\n' + out2); process.exit(1) }
d = args()
if (/agent\nlaunch|terminal\nclose/.test(d)) {
  console.error('autonomy-fresh: captain hợp lệ không được kill/spawn lại:\n' + d); process.exit(1)
}

// ── 3) alive, KHÔNG --autonomy → hành vi cũ: không làm gì ──
writeFileSync(argsLog, '')
writeFileSync(bufferFile, 'contract cũ bất kỳ')
const out3 = runSpawn()
if (!/ĐÃ online/.test(out3)) { console.error('legacy: không --autonomy phải giữ hành vi cũ (bỏ qua):\n' + out3); process.exit(1) }
if (/agent\nlaunch/.test(args())) { console.error('legacy: không --autonomy không được spawn lại'); process.exit(1) }

console.log('team-captain-stale tests: PASS')
