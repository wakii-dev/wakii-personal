// HOI-56 P1 review — Bash-write bypass khi gate pending: team-chat plan phải
// đặt marker planGateOpen:true (guard Bash story-guard-plan-gate đọc marker,
// không đọc DB) → pending chặn Bash-write; gate-resolve --plan đóng marker → qua.
// Chạy bins THẬT (pattern spawnSync team-open-items.test.mjs).
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = dirname(fileURLToPath(import.meta.url))
const TEAM_CHAT = join(HERE, '..', 'bin', 'team-chat')
const TEAM_ORCH = join(HERE, '..', 'bin', 'team-orch')
const GUARD = join(HERE, '..', 'bin', 'story-guard-plan-gate')
const HOOK = join(HERE, '..', 'bin', 'plan-gate-db-hook')

function mkEnv(root) {
  return {
    ...process.env,
    ORCA_APP_DATA: join(root, 'appdata'),
    TEAM_TASK_GATES_DIR: join(root, 'gates'),
    ORCA_AGENT_PANE: '', // không đăng ký — tránh fence P0-2
    PWD: '',
    // hook exempt os.tmpdir() — TMPDIR riêng KHÔNG chứa lane để lane counts as code
    TMPDIR: join(root, 'tdir'),
  }
}

// guard Bash payload có chữ ký ghi (">") — guard chặn khi marker planGateOpen
const bashWrite = (lane) =>
  JSON.stringify({ tool_name: 'Bash', cwd: lane, tool_input: { command: `echo x > ${lane}/a.ts` } })

describe('plan-gate P1 — Bash-write bypass qua marker', () => {
  const root = mkdtempSync(join(tmpdir(), 'pg-bypass-'))
  const lane = join(root, 'lane')
  mkdirSync(join(lane, 'src'), { recursive: true })
  mkdirSync(join(mkEnv(root).TMPDIR), { recursive: true })
  mkdirSync(join(mkEnv(root).ORCA_APP_DATA, 'team-chat'), { recursive: true })
  const env = mkEnv(root)
  env.PWD = lane // team-chat plan đặt marker theo PWD (cwd LOGICAL của shell worker)
  const dbPath = join(env.ORCA_APP_DATA, 'team-chat', 'team-chat.db')

  it('lifecycle: plan → pending chặn Bash + hook · resolve → đóng marker + mở cả hai', async () => {
    const { initTeamDb } = await import(join(HERE, '..', '..', 'lib', 'team-db.mjs'))
    initTeamDb(dbPath)

    // worker post [PLAN] từ cwd lane — tạo gate DB pending + marker planGateOpen
    const plan = spawnSync('bash', [TEAM_CHAT, 'plan', 'files | tests | 5p', '--channel', 'orca'], { cwd: lane, env, encoding: 'utf8' })
    expect(plan.status).toBe(0)
    expect(plan.stdout).toContain('[PLAN]')

    // marker tồn tại + planGateOpen true (chưa resolve)
    const marker = join(env.TEAM_TASK_GATES_DIR, Buffer.from(lane).toString('base64url') + '.json')
    expect(JSON.parse(readFileSync(marker, 'utf8')).planGateOpen).toBe(true)

    // guard Bash-write (marker) chặn khi pending
    const gPending = spawnSync('python3', [GUARD], { cwd: lane, env, input: bashWrite(lane), encoding: 'utf8' })
    expect(gPending.status).toBe(2)

    // hook Write (DB) cũng chặn khi pending — 2 lớp độc lập
    const hPending = spawnSync('node', [HOOK], { cwd: lane, env, input: JSON.stringify({ tool_name: 'Edit', cwd: lane, tool_input: { file_path: join(lane, 'src', 'a.ts') } }), encoding: 'utf8' })
    expect(hPending.status).toBe(2)

    // captain duyệt — đóng marker + approve DB (không --id → chỉ plan-gate team)
    const resolve = spawnSync('bash', [TEAM_ORCH, 'gate-resolve', '--plan', '--worktree', lane], { cwd: lane, env, encoding: 'utf8' })
    expect(resolve.status).toBe(0)
    expect(resolve.stdout).toContain('plan-gate CLOSED')

    // marker đã đóng (planGateOpen false)
    expect(JSON.parse(readFileSync(marker, 'utf8')).planGateOpen).toBe(false)

    // guard Bash qua; hook Write qua (gate approved trong DB)
    const gOpen = spawnSync('python3', [GUARD], { cwd: lane, env, input: bashWrite(lane), encoding: 'utf8' })
    expect(gOpen.status).toBe(0)
    const hOpen = spawnSync('node', [HOOK], { cwd: lane, env, input: JSON.stringify({ tool_name: 'Edit', cwd: lane, tool_input: { file_path: join(lane, 'src', 'a.ts') } }), encoding: 'utf8' })
    expect(hOpen.status).toBe(0)

    const db = new DatabaseSync(dbPath)
    const gate = db.prepare('SELECT status FROM gates ORDER BY created_at DESC LIMIT 1').get()
    expect(gate.status).toBe('approved')
    db.close()
    rmSync(root, { recursive: true, force: true })
  })
})

// ===== HOI-58 P2 audit — 3 mục E2E (mỗi test môi trường riêng) =====

function mkLane(tag) {
  const root = mkdtempSync(join(tmpdir(), 'pg-p2-' + tag + '-'))
  const lane = join(root, 'lane')
  mkdirSync(join(lane, 'src'), { recursive: true })
  const env = mkEnv(root)
  mkdirSync(env.TMPDIR, { recursive: true })
  mkdirSync(env.ORCA_APP_DATA, { recursive: true })
  const dbPath = join(env.ORCA_APP_DATA, 'team-chat', 'team-chat.db')
  return { root, lane, env, dbPath }
}

const hookCall = ({ cwd, env, filePath }) =>
  spawnSync('node', [HOOK], { cwd, env, input: JSON.stringify({ tool_name: 'Edit', cwd, tool_input: { file_path: filePath } }), encoding: 'utf8' })

async function insertGate(dbPath, fields) {
  const { initTeamDb } = await import(join(HERE, '..', '..', 'lib', 'team-db.mjs'))
  initTeamDb(dbPath)
  const db = new DatabaseSync(dbPath)
  db.prepare("INSERT INTO gates (id, kind, worktree, status, created_at) VALUES (?, ?, ?, ?, ?)").run(
    fields.id, fields.kind, fields.worktree, fields.status, fields.createdAt)
  db.close()
}

describe('P2-2 — team-chat plan chạy từ subdirectory: gate row + marker chuẩn hoá lên worktree root', () => {
  it('plan từ <wt>/src → gate row worktree = root, hook tại root thấy gate pending', async () => {
    const { execFileSync } = await import('node:child_process')
    const { root, lane, env, dbPath } = mkLane('subdir')
    const { initTeamDb } = await import(join(HERE, '..', '..', 'lib', 'team-db.mjs'))
    initTeamDb(dbPath)
    execFileSync('git', ['init', '-q', lane])
    execFileSync('git', ['-C', lane, 'config', 'user.email', 't@t.local'])
    execFileSync('git', ['-C', lane, 'config', 'user.name', 't'])
    const sub = join(lane, 'src')
    env.PWD = sub // worker chạy plan từ subdirectory
    const plan = spawnSync('bash', [TEAM_CHAT, 'plan', 'files | tests | 5p', '--channel', 'orca'], { cwd: sub, env, encoding: 'utf8' })
    expect(plan.status).toBe(0)
    expect(plan.stdout).toContain('[PLAN]')

    const db = new DatabaseSync(dbPath)
    const gate = db.prepare('SELECT worktree FROM gates ORDER BY created_at DESC, rowid DESC LIMIT 1').get()
    db.close()
    // trước fix: worktree = realpath(subdir) — hook tại root không thấy gate
    expect([lane, lane.replace(/^\/var\//, '/private/var/')]).toContain(gate.worktree)

    // hook chạy tại root phải thấy gate pending → chặn Edit code
    const h = hookCall({ cwd: lane, env, filePath: join(lane, 'src', 'a.ts') })
    expect(h.status).toBe(2)

    // captain resolve tại root → mở (approve khớp root)
    const resolve = spawnSync('bash', [TEAM_ORCH, 'gate-resolve', '--plan', '--worktree', lane], { cwd: lane, env, encoding: 'utf8' })
    expect(resolve.status).toBe(0)
    expect(resolve.stdout).toContain('plan-gate CLOSED')
    const hOpen = hookCall({ cwd: lane, env, filePath: join(lane, 'src', 'a.ts') })
    expect(hOpen.status).toBe(0)
    rmSync(root, { recursive: true, force: true })
  })
})

describe('P2-3 — hook SELECT filter kind: gate kind khác (design) approved không mở plan-gate', () => {
  it('kind=design status=approved + không gate plan → hook chặn code file', async () => {
    const { root, lane, env, dbPath } = mkLane('kind')
    await insertGate(dbPath, { id: 'gd-design', kind: 'design', worktree: lane, status: 'approved', createdAt: Date.now() })
    const h = hookCall({ cwd: lane, env, filePath: join(lane, 'src', 'a.ts') })
    // trước fix: SELECT không filter kind → bắt design approved → allow (lộ)
    expect(h.status).toBe(2)
    rmSync(root, { recursive: true, force: true })
  })
})

describe('P2-4 — gate approved chỉ áp dụng file trong worktree', () => {
  it('approved + file_path ngoài lane → exit 2 · trong lane → exit 0', async () => {
    const { root, lane, env, dbPath } = mkLane('cross')
    await insertGate(dbPath, { id: 'pg-cross', kind: 'plan', worktree: lane, status: 'approved', createdAt: Date.now() })
    // trước fix: hook chỉ nhìn gate theo cwd, filePath ngoài lane vẫn allow
    const hOut = hookCall({ cwd: lane, env, filePath: join(root, 'other', 'x.ts') })
    expect(hOut.status).toBe(2)
    expect(hOut.stderr).toContain('ngoài worktree')
    const hIn = hookCall({ cwd: lane, env, filePath: join(lane, 'src', 'a.ts') })
    expect(hIn.status).toBe(0)
    rmSync(root, { recursive: true, force: true })
  })
})
