#!/usr/bin/env node
// Defect 05/12 — MCP resolve_gate thiếu RECEIPT vào room: team-orch gate-resolve
// lookup room chỉ khớp ĐÚNG 1 path (rooms DB giữ logical /tmp/wt/orca, resolve
// chạy với physical /private/tmp/... qua symlink macOS) → RROOM rỗng → skip
// RECEIPT "gate CLOSED" → worker poll room đứng gate vĩnh viễn.
// Fix: lookup khớp CẢ logical + realpath (cùng pattern UPDATE gates).
// RED trước patch: resolve theo path vật lý KHÔNG sinh tin RECEIPT trong room.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, symlinkSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ORCH = join(HERE, '..', 'bin', 'team-orch')
const root = mkdtempSync(join(tmpdir(), 't-gate-rcpt-'))
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })

const fakeOrca = join(root, 'orca')
writeFileSync(fakeOrca, '#!/bin/bash\ncase "$1" in *) echo \'{"result":{}}\' ;; esac\n')
chmodSync(fakeOrca, 0o755)

const appData = join(root, 'appdata')
mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
db.prepare("INSERT INTO rooms (id, worktree, status) VALUES ('orcar', ?, 'open')").run(join(root, 'link'))

// rooms.worktree lưu path LOGICAL (symlink) như room thật; captain resolve theo
// path VẬT LÝ (realpath — /tmp↔/private/tmp trên macOS).
const logical = join(root, 'link')
const realDir = join(root, 'realwt')
mkdirSync(realDir, { recursive: true })
symlinkSync(realDir, logical, 'dir')
const physical = realpathSync(logical)

const env = { ...process.env, ORCA_BIN: fakeOrca, HOME: root,
  ORCA_APP_DATA: appData, TEAM_TASK_GATES_DIR: join(root, 'gates'),
  TEAM_REPO_ID: 'r1', ORCA_AGENT_PANE: '' }

const r = spawnSync('bash', [ORCH, 'gate-resolve', '--plan', '--worktree', physical],
  { env, encoding: 'utf8' })
if (r.status !== 0) { console.error('gate-resolve exit ' + r.status + ': ' + r.stderr); process.exit(1) }

const msg = db.prepare(
  "SELECT payload FROM messages WHERE room = 'orcar' AND payload LIKE '%RECEIPT gate CLOSED%' ORDER BY id DESC LIMIT 1"
).get()
if (!msg) {
  console.error('RED: resolve theo path vật lý nhưng room chỉ khai path logical — KHÔNG có tin RECEIPT gate CLOSED (worker đứng gate)')
  process.exit(1)
}
console.log('PASS gate-resolve-receipt-room: RECEIPT gate CLOSED vào room qua path vật lý (realpath khớp)')
