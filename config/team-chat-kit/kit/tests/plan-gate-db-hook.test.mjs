// (tk_380994da5a/1.2) containment theo worktree CHỨA FILE — test hook qua spawn
// với fake ORCA_APP_DATA (db tạm có rooms + gates), không đụng db thật.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'plan-gate-db-hook')
const LIB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'plan-gate.mjs')

function makeEnv(fakeAppData) {
  const env = { ...process.env, ORCA_APP_DATA: fakeAppData }
  delete env.WAKII_GUARD_OFF
  delete env.TEAM_PLAN_GATE_OFF
  return env
}

async function makeFakeAppData(t, { rooms, gateWorktree, gateStatus }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `hooktest-${t.name}-`))
  fs.mkdirSync(path.join(dir, 'team-chat'), { recursive: true })
  const dbPath = path.join(dir, 'team-chat', 'team-chat.db')
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(dbPath)
  db.exec("CREATE TABLE rooms (id TEXT PRIMARY KEY, worktree TEXT)")
  db.exec("CREATE TABLE gates (id TEXT PRIMARY KEY, kind TEXT, worktree TEXT, status TEXT, plan TEXT, created_at INTEGER, resolved_at INTEGER)")
  for (const wt of rooms) db.prepare('INSERT INTO rooms (id, worktree) VALUES (?, ?)').run('r-' + Math.abs(wt.length) + '-' + wt.slice(-12), wt)
  if (gateWorktree) db.prepare("INSERT INTO gates (id, kind, worktree, status, plan, created_at) VALUES ('pg_t','plan',?,?,'plan x',1)").run(gateWorktree, gateStatus)
  db.close()
  return dir
}

function runHook(fakeAppData, payload) {
  const res = spawnSync('node', [HOOK], {
    input: JSON.stringify(payload),
    env: makeEnv(fakeAppData),
    encoding: 'utf8',
  })
  return { exit: res.status, err: res.stderr }
}

// package.json "type": "module" của kit source khiến bin require() văng khi chạy
// trực tiếp từ source — hook dùng bản install (CJS). Test copy bin+lib sang
// sandbox không có type:module (mô phỏng bản install, cùng nội dung).
function copyHookToSandbox(fakeAppData) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'hooksandbox-'))
  fs.mkdirSync(path.join(sandbox, 'bin'), { recursive: true })
  fs.mkdirSync(path.join(sandbox, 'lib'), { recursive: true })
  fs.copyFileSync(HOOK, path.join(sandbox, 'bin', 'plan-gate-db-hook'))
  fs.copyFileSync(LIB, path.join(sandbox, 'lib', 'plan-gate.mjs'))
  fs.writeFileSync(path.join(sandbox, 'package.json'), JSON.stringify({ name: 'hooktest' }))
  return sandbox
}

test('1.2 containment: file trong worktree có gate approved → allow (exit 0)', async (t) => {
  const wt = '/fake/wt/epic-a'
  const fake = await makeFakeAppData(t, { rooms: [wt], gateWorktree: wt, gateStatus: 'approved' })
  const sandbox = copyHookToSandbox(fake)
  const res = spawnSync('node', [path.join(sandbox, 'bin', 'plan-gate-db-hook')], {
    input: JSON.stringify({ tool_name: 'Edit', cwd: '/elsewhere', tool_input: { file_path: wt + '/src/probe.ts' } }),
    env: makeEnv(fake),
    encoding: 'utf8',
  })
  assert.equal(res.status, 0, res.stderr)
})

test('1.2 containment: worktree gate pending → block đúng gate', async (t) => {
  const wt = '/fake/wt/epic-b'
  const fake = await makeFakeAppData(t, { rooms: [wt], gateWorktree: wt, gateStatus: 'pending' })
  const sandbox = copyHookToSandbox(fake)
  const res = spawnSync('node', [path.join(sandbox, 'bin', 'plan-gate-db-hook')], {
    input: JSON.stringify({ tool_name: 'Edit', cwd: '/elsewhere', tool_input: { file_path: wt + '/src/x.ts' } }),
    env: makeEnv(fake),
    encoding: 'utf8',
  })
  assert.equal(res.status, 2)
  assert.match(res.stderr, /đang chờ duyệt/)
})

test('1.2 containment: file ngoài mọi worktree → block (không có gate)', async (t) => {
  const fake = await makeFakeAppData(t, { rooms: ['/fake/wt/other'], gateWorktree: '/fake/wt/other', gateStatus: 'approved' })
  const sandbox = copyHookToSandbox(fake)
  const res = spawnSync('node', [path.join(sandbox, 'bin', 'plan-gate-db-hook')], {
    input: JSON.stringify({ tool_name: 'Edit', cwd: '/x', tool_input: { file_path: '/unregistered/repo/src/y.ts' } }),
    env: makeEnv(fake),
    encoding: 'utf8',
  })
  assert.equal(res.status, 2)
  assert.match(res.stderr, /không có gate/)
})

test('1.2 containment: nested worktree — longest prefix thắng', async (t) => {
  const parent = '/fake/wt/parent'
  const child = '/fake/wt/parent/epic-child'
  const fake = await makeFakeAppData(t, {
    rooms: [parent, child],
    gateWorktree: child,
    gateStatus: 'approved',
  })
  const sandbox = copyHookToSandbox(fake)
  const res = spawnSync('node', [path.join(sandbox, 'bin', 'plan-gate-db-hook')], {
    input: JSON.stringify({ tool_name: 'Edit', cwd: '/x', tool_input: { file_path: child + '/src/nested.ts' } }),
    env: makeEnv(fake),
    encoding: 'utf8',
  })
  assert.equal(res.status, 0, res.stderr)
})
