// HOI-56 — gate lifecycle trong team-chat.db: plan tạo gate pending → captain
// approve → hook đọc theo worktree. Mapping worktree/pane/task đúng.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { approvePlanGate, createPlanGate, initTeamDb, latestGateForWorktree } from './team-db.mjs'

let dir

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'team-db-gates-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('plan-gate lifecycle', () => {
  it('create → pending; approve → approved với resolved_at', () => {
    const db = initTeamDb(join(dir, 'lifecycle.db'))
    const g = createPlanGate(db, {
      worktree: '/wt/hoi56',
      pane: 'term_a',
      task: 'task_beeec35adafa',
      room: 'orca',
      plan: 'files | tests | 45p',
      createdBy: 'weaver-2',
    })
    expect(g.id).toMatch(/^pg-/)
    expect(g.status).toBe('pending')
    expect(latestGateForWorktree(db, '/wt/hoi56').status).toBe('pending')

    const ok = approvePlanGate(db, g.id)
    expect(ok).toBe(true)
    const done = latestGateForWorktree(db, '/wt/hoi56')
    expect(done.status).toBe('approved')
    expect(done.resolved_at).toBeGreaterThan(0)
  })

  it('latestGateForWorktree trả gate MỚI NHẤT theo worktree — approve gate cũ không mở lane mới', () => {
    const db = initTeamDb(join(dir, 'latest.db'))
    const g1 = createPlanGate(db, { worktree: '/wt/x', pane: 'p1', room: 'orca', plan: 'v1', createdBy: 'w' })
    approvePlanGate(db, g1.id)
    const g2 = createPlanGate(db, { worktree: '/wt/x', pane: 'p1', room: 'orca', plan: 'v2', createdBy: 'w' })
    const latest = latestGateForWorktree(db, '/wt/x')
    expect(latest.id).toBe(g2.id)
    expect(latest.status).toBe('pending')
  })

  it('mapping đúng worktree — gate lane khác không mở lane này', () => {
    const db = initTeamDb(join(dir, 'mapping.db'))
    const g = createPlanGate(db, { worktree: '/wt/a', pane: 'pa', room: 'orca', plan: 'x', createdBy: 'w' })
    approvePlanGate(db, g.id)
    expect(latestGateForWorktree(db, '/wt/b')).toBeNull()
  })

  it('worktree khác room không thấy gate của nhau (query theo worktree, không theo room)', () => {
    const db = initTeamDb(join(dir, 'roomsplit.db'))
    const g = createPlanGate(db, { worktree: '/wt/a', pane: 'pa', room: 'room-a', plan: 'x', createdBy: 'w' })
    approvePlanGate(db, g.id)
    expect(latestGateForWorktree(db, '/wt/a').status).toBe('approved')
    expect(latestGateForWorktree(db, '/wt/a').room).toBe('room-a')
  })

  it('approve gate không tồn tại → false (fail-loud cho captain gõ sai id)', () => {
    const db = initTeamDb(join(dir, 'nofound.db'))
    expect(approvePlanGate(db, 'pg-khong-ton-tai')).toBe(false)
  })

  it('approve gate đã approved (idempotent) → true, không nhân row', () => {
    const db = initTeamDb(join(dir, 'idem.db'))
    const g = createPlanGate(db, { worktree: '/wt/i', pane: 'pi', room: 'orca', plan: 'x', createdBy: 'w' })
    approvePlanGate(db, g.id)
    expect(approvePlanGate(db, g.id)).toBe(true)
    const rows = db.prepare('SELECT COUNT(*) AS n FROM gates WHERE id = ?').get(g.id)
    expect(rows.n).toBe(1)
  })
})
