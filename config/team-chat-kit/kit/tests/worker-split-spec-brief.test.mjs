#!/usr/bin/env node
// Defect 05/12 — D1: team-worker-split không nhận --task/--spec-file (captain
// dùng script này trực tiếp theo captain.md) → brief không có Task/spec, worker
// ACK rồi ngồi trống. D3: brief kết 'Xác nhận 1 tin rồi nhận lệnh' + poll
// 'bash -c until…' bị story-guard-plan-gate chặn → worker end turn đứng idle.
// Fix: 2 flag mới + SPEC_NOTE trỏ path + nhánh Task-đã-gán 'LÀM NGAY' + gate-wait.
// RED trước patch: dry-run không có [brief]/[spec], flag bị nuốt im.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { initTeamDb } from '../../lib/team-db.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const SPLIT = join(HERE, '..', 'bin', 'team-worker-split')
const root = mkdtempSync(join(tmpdir(), 't-split-spec-'))
process.on('exit', () => { try { execFileSync('pkill', ['-f', root], { stdio: 'ignore' }) } catch {} })
mkdirSync(join(root, 'chat'), { recursive: true })
writeFileSync(join(root, 'chat', 'roster.json'), JSON.stringify({ concurrency: 3, defaultProvider: 'claude' }))
const specFile = join(root, 'spec-debt.md')
writeFileSync(specFile, '# Spec\n- DoD: đỏ→xanh\n')
const appData = join(root, 'appdata')
mkdirSync(join(appData, 'team-chat'), { recursive: true })
const dbPath = join(appData, 'team-chat', 'team-chat.db')
initTeamDb(dbPath)
const db = new DatabaseSync(dbPath)
db.prepare("INSERT INTO rooms (id, worktree, status) VALUES ('orcar', ?, 'open')").run(root)
db.prepare("INSERT INTO workers (pane, name, room, worktree, hired_at, ended_at) VALUES ('term_cap', 'captain', 'orcar', ?, ?, NULL)").run(root, Date.now())
const env = { ...process.env, WAKII_CLAUDE_HOME: root, ORCA_BIN: join(root, 'no-orca-needed'), ORCA_APP_DATA: appData }

const die = (m) => { console.error('FAIL: ' + m); process.exit(1) }

const r = spawnSync('bash', [SPLIT, '--room', 'orcar', '--name', 'wnew',
  '--task', 'Vá 3 defect team-chat',
  '--spec-file', specFile,
  '--print-spawn-cmd'], { env, encoding: 'utf8' })
if (r.status !== 0) die('dry-run exit ' + r.status + ': ' + (r.stderr || r.stdout).slice(0, 300))
const out = r.stdout

// D1 — brief phải mang Task + spec pointer
if (!out.includes('[brief]')) die('dry-run thiếu [brief] — flag --task/--spec-file bị nuốt im (RED)')
if (!out.includes('Task: Vá 3 defect team-chat')) die('brief thiếu dòng Task')
if (!out.includes('Nhiệm vụ đầy đủ ở ' + specFile)) die('brief thiếu spec pointer tới ' + specFile)
// D3 — Task đã gán → làm ngay sau ACK, không 'Xác nhận 1 tin rồi nhận lệnh'
if (!out.includes('LÀM NGAY')) die('brief thiếu nhánh Task-đã-gán (LÀM NGAY)')
if (out.includes('Xác nhận 1 tin rồi nhận lệnh.')) die('brief vẫn kết bằng chờ lệnh dù Task đã gán')
// D3 — poll gate bằng gate-wait, hết lệnh 'bash -c until' bị guard chặn
if (!out.includes('gate-wait --worktree')) die('brief thiếu lệnh gate-wait')
if (out.includes('bash -c')) die('brief còn lệnh poll bash -c (bị guard G3.5 chặn)')

console.log('PASS worker-split-spec-brief: brief mang Task + spec pointer + nhánh LÀM NGAY + gate-wait')
