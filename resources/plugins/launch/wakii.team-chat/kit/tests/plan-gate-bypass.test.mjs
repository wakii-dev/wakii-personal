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
