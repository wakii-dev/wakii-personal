#!/usr/bin/env node
// file-scope-guard tests (HOI-44 phần 3) — DoD đo được:
// • spawn trùng file lane đang sống → bị chặn (ok=false) + nêu lane + file
// • lane xong (ended_at) → "lock tự nhả": không còn conflict
// • khác room / không trùng → ok; lỗi DB → fail-open ok=true kèm error
// • fileScope meta lane trước đối chiếu được.
// Chạy: node tests/file-scope-guard-tests.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const testsDir = dirname(fileURLToPath(import.meta.url))
const GUARD = resolve(testsDir, '../kit/lib/file-scope-guard.py')

let pass = 0, fail = 0
const failures = []
function check(caseId, name, cond, detail = '') {
  const ok = cond === true
  if (ok) pass++
  else { fail++; failures.push(`${caseId} ${name}${detail ? ' — ' + detail : ''}`) }
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${caseId} ${name}${ok ? '' : ' — ' + (detail || 'assert sai')}`)
}

function resolvePython() {
  for (const name of ['python3', 'python', 'py']) {
    const r = spawnSync(name, ['--version'], { encoding: 'utf8', timeout: 15000 })
    if (r.status === 0) return name
  }
  throw new Error('không tìm thấy python3/python/py chạy được')
}
const PY = resolvePython()

function tempDir(tag) { return mkdtempSync(join(tmpdir(), `fsg-${tag}-`)) }

function makeDb(dir) {
  const dbPath = join(dir, 'team-chat.db')
  const db = new DatabaseSync(dbPath)
  db.exec(`CREATE TABLE workers (pane TEXT PRIMARY KEY, name TEXT NOT NULL, room TEXT NOT NULL,
    provider TEXT DEFAULT 'claude', agent TEXT, worktree TEXT, task TEXT, run TEXT, dispatch TEXT,
    hired_at INTEGER, ended_at INTEGER, meta TEXT DEFAULT '{}')`)
  return { db, dbPath }
}

function insertWorker(db, { pane, name, room, task = '', meta = '{}', ended = null }) {
  db.prepare('INSERT INTO workers (pane, name, room, task, meta, hired_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(pane, name, room, task, meta, Date.now(), ended)
}

function runGuard(dbPath, room, specText) {
  const r = spawnSync(PY, [GUARD, dbPath, room, '', '-'], {
    input: specText, encoding: 'utf8', timeout: 20000,
  })
  if (r.status !== 0 || !r.stdout.trim()) return { error: r.stderr || 'guard hết stdout' }
  try { return JSON.parse(r.stdout) } catch { return { error: 'JSON hỏng: ' + r.stdout.slice(0, 200) } }
}

const SPEC_TRUNG = 'Sửa resources/plugins/launch/wakii.team-chat/lib/team-db.mjs + tests mới.'
const SPEC_KHAC = 'Viết docs/superpowers/specs/moi.md và panel.html chip duyệt.'

// S1 — spawn trùng file lane đang sống → chặn, nêu lane + file
{
  const dir = tempDir('s1')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'weaver', room: 'orca', task: 'refactor lib/team-db.mjs seam DI' })
  const out = runGuard(dbPath, 'orca', SPEC_TRUNG)
  check('S1', 'ok=false khi trùng file', out.ok === false, JSON.stringify(out).slice(0, 200))
  check('S1', 'conflict nêu đúng file 2-segment', (out.conflicts || []).some((c) => c.file === 'lib/team-db.mjs'),
    JSON.stringify(out.conflicts))
  check('S1', 'conflict nêu đúng lane', (out.conflicts || [])[0]?.lane === 'weaver')
  db.close(); rmSync(dir, { recursive: true, force: true })
}

// S2 — lane xong (ended_at) → lock tự nhả, spawn lại ok
{
  const dir = tempDir('s2')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'weaver', room: 'orca', task: 'refactor lib/team-db.mjs', ended: Date.now() })
  const out = runGuard(dbPath, 'orca', SPEC_TRUNG)
  check('S2', 'lane DONE → ok=true (lock nhả)', out.ok === true, JSON.stringify(out).slice(0, 200))
  db.close(); rmSync(dir, { recursive: true, force: true })
}

// S3 — khác room → không chặn
{
  const dir = tempDir('s3')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'weaver', room: 'wakii-site', task: 'sửa lib/team-db.mjs' })
  const out = runGuard(dbPath, 'orca', SPEC_TRUNG)
  check('S3', 'lane room khác → ok=true', out.ok === true, JSON.stringify(out).slice(0, 200))
  db.close(); rmSync(dir, { recursive: true, force: true })
}

// S4 — fileScope meta lane trước vẫn đối chiếu (task text rỗng)
{
  const dir = tempDir('s4')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'smith', room: 'orca', task: '', meta: JSON.stringify({ fileScope: 'panel.html|lib/team-db.mjs' }) })
  const out = runGuard(dbPath, 'orca', SPEC_KHAC)
  check('S4', 'fileScope meta → chặn panel.html', out.ok === false && (out.conflicts || []).some((c) => c.file === 'panel.html'),
    JSON.stringify(out).slice(0, 200))
  db.close(); rmSync(dir, { recursive: true, force: true })
}

// S5 — spec không đụng file nào → ok, files rỗng
{
  const dir = tempDir('s5')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'weaver', room: 'orca', task: 'sửa lib/team-db.mjs' })
  const out = runGuard(dbPath, 'orca', 'Chỉ trả lời câu hỏi, không sửa file.')
  check('S5', 'không có file trong spec → ok=true files=[]', out.ok === true && out.files.length === 0,
    JSON.stringify(out).slice(0, 200))
  db.close(); rmSync(dir, { recursive: true, force: true })
}

// S6 — absolute path khớp repo-relative (2 segment cuối)
{
  const dir = tempDir('s6')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'weaver', room: 'orca', task: 'sửa /Users/x/repo/orca/lib/team-db.mjs' })
  const out = runGuard(dbPath, 'orca', 'touch lib/team-db.mjs')
  check('S6', 'absolute vs relative → vẫn trùng', out.ok === false, JSON.stringify(out).slice(0, 200))
  db.close(); rmSync(dir, { recursive: true, force: true })
}

// S7 — DB chưa init → fail-open ok=true kèm error (không chặn vì lỗi infra)
{
  const dir = tempDir('s7')
  const dbPath = join(dir, 'khong-ton-tai.db')
  const out = runGuard(dbPath, 'orca', SPEC_TRUNG)
  check('S7', 'DB lỗi → fail-open ok=true', out.ok === true && typeof out.error === 'string', JSON.stringify(out).slice(0, 200))
  rmSync(dir, { recursive: true, force: true })
}

// S8 — index.ts khác thư mục không nhận nhầm
{
  const dir = tempDir('s8')
  const { db, dbPath } = makeDb(dir)
  insertWorker(db, { pane: 'term_a', name: 'weaver', room: 'orca', task: 'sửa app/shell/index.ts' })
  const out = runGuard(dbPath, 'orca', 'sửa src/remotes/tasks/index.ts')
  check('S8', 'cùng tên file khác thư mục → không conflict', out.ok === true, JSON.stringify(out).slice(0, 200))
  db.close(); rmSync(dir, { recursive: true, force: true })
}

console.log(`\nfile-scope-guard: ${pass} PASS, ${fail} FAIL${failures.length ? '\n  ' + failures.join('\n  ') : ''}`)
process.exit(fail > 0 ? 1 : 0)
