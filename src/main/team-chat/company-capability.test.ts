// BO-010B acceptance tests — company_capabilities registry (plan §5.2, §7.2).
// CHỈ registry: CRUD + validate + audit. KHÔNG permission grants / policy
// engine (BO-011 lo sau) — slice này không suy permission.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác — tự dọn bảng v19 + audit trước mỗi test
// để assert isolation (không cần seed registry: capability không FK ai).
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_capabilities').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

describe('Capability — register/read round-trip', () => {
  it('register → getCapability round-trip đủ trường; description null mặc định', async () => {
    const svc = await import('./company-capability')

    const record = svc.registerCapability({
      capabilityId: 'read-repo',
      action: 'read-repo',
      resourceType: 'repo',
      riskTier: 'R0',
      actor: 'ceo'
    })
    expect(record.capabilityId).toBe('read-repo')
    expect(record.action).toBe('read-repo')
    expect(record.resourceType).toBe('repo')
    expect(record.riskTier).toBe('R0')
    expect(record.description).toBeNull()
    expect(record.createdAt).toBeGreaterThan(0)
    expect(record.updatedAt).toBe(record.createdAt)

    expect(svc.getCapability('read-repo')).toEqual(record)
    expect(svc.getCapability('ghost')).toBeNull()
  })

  it('description non-empty giữ nguyên; getCapabilityByAction tìm theo action', async () => {
    const svc = await import('./company-capability')
    svc.registerCapability({
      capabilityId: 'deploy-prod',
      action: 'deploy-production',
      resourceType: 'environment',
      riskTier: 'R3',
      description: 'Deploy lên production',
      actor: 'ceo'
    })
    expect(svc.getCapabilityByAction('deploy-production')?.capabilityId).toBe('deploy-prod')
    expect(svc.getCapabilityByAction('deploy-production')?.description).toBe(
      'Deploy lên production'
    )
    expect(svc.getCapabilityByAction('read-repo')).toBeNull()
  })

  it('duplicate action (khác capabilityId) → throw', async () => {
    const svc = await import('./company-capability')
    svc.registerCapability({
      capabilityId: 'read-repo',
      action: 'read-repo',
      resourceType: 'repo',
      riskTier: 'R0',
      actor: 'ceo'
    })
    expect(() =>
      svc.registerCapability({
        capabilityId: 'read-repo-2',
        action: 'read-repo',
        resourceType: 'worktree',
        riskTier: 'R1',
        actor: 'ceo'
      })
    ).toThrow(/đã tồn tại/)
  })

  it('duplicate capabilityId → throw', async () => {
    const svc = await import('./company-capability')
    svc.registerCapability({
      capabilityId: 'read-repo',
      action: 'read-repo',
      resourceType: 'repo',
      riskTier: 'R0',
      actor: 'ceo'
    })
    expect(() =>
      svc.registerCapability({
        capabilityId: 'read-repo',
        action: 'read-repo-alt',
        resourceType: 'repo',
        riskTier: 'R0',
        actor: 'ceo'
      })
    ).toThrow(/đã tồn tại/)
  })

  it('enum rắn: risk_tier/resource_type lạ, action sai format/rỗng → throw NGOÀI DB', async () => {
    const svc = await import('./company-capability')
    expect(() =>
      svc.registerCapability({
        capabilityId: 'a',
        action: 'a',
        resourceType: 'repo',
        riskTier: 'R9' as never,
        actor: 'ceo'
      })
    ).toThrow(/risk_tier|riskTier/)
    expect(() =>
      svc.registerCapability({
        capabilityId: 'a',
        action: 'a',
        resourceType: 'galaxy' as never,
        riskTier: 'R0',
        actor: 'ceo'
      })
    ).toThrow(/resource_type|resourceType/)
    expect(() =>
      svc.registerCapability({
        capabilityId: 'a',
        action: 'Bad_Action',
        resourceType: 'repo',
        riskTier: 'R0',
        actor: 'ceo'
      })
    ).toThrow(/action/)
    expect(() =>
      svc.registerCapability({
        capabilityId: '',
        action: 'a',
        resourceType: 'repo',
        riskTier: 'R0',
        actor: 'ceo'
      })
    ).toThrow(/capabilityId/)
    expect(() =>
      svc.registerCapability({
        capabilityId: 'a',
        action: 'a',
        resourceType: 'repo',
        riskTier: 'R0',
        actor: '  '
      })
    ).toThrow(/actor/)
  })
})

describe('Capability — revoke', () => {
  it('revoke → row mất + audit revoke có beforeJson; revoke lần 2 → throw', async () => {
    const svc = await import('./company-capability')
    const record = svc.registerCapability({
      capabilityId: 'read-repo',
      action: 'read-repo',
      resourceType: 'repo',
      riskTier: 'R0',
      actor: 'ceo'
    })

    const revoked = svc.revokeCapability('read-repo', { actor: 'ceo' })
    expect(revoked).toEqual(record)
    expect(svc.getCapability('read-repo')).toBeNull()

    const events = svc.listAuditEvents('capability', 'read-repo')
    const revoke = events.find((e) => e.action === 'revoke')
    expect(revoke).toBeDefined()
    expect(JSON.parse(revoke?.beforeJson ?? '{}')).toEqual(record)
    expect(revoke?.afterJson).toBeNull()

    expect(() => svc.revokeCapability('read-repo', { actor: 'ceo' })).toThrow(
      /không có|không tồn tại/
    )
  })
})

describe('Capability — list', () => {
  it('listCapabilities() ORDER BY risk_tier, action; filter riskTier', async () => {
    const svc = await import('./company-capability')
    svc.registerCapability({
      capabilityId: 'c-deploy-staging',
      action: 'deploy-staging',
      resourceType: 'environment',
      riskTier: 'R2',
      actor: 'ceo'
    })
    svc.registerCapability({
      capabilityId: 'c-read-repo',
      action: 'read-repo',
      resourceType: 'repo',
      riskTier: 'R0',
      actor: 'ceo'
    })
    svc.registerCapability({
      capabilityId: 'c-edit-file',
      action: 'edit-file',
      resourceType: 'worktree',
      riskTier: 'R1',
      actor: 'ceo'
    })
    svc.registerCapability({
      capabilityId: 'c-run-tests',
      action: 'run-tests',
      resourceType: 'worktree',
      riskTier: 'R0',
      actor: 'ceo'
    })

    expect(svc.listCapabilities().map((c) => c.action)).toEqual([
      'read-repo',
      'run-tests',
      'edit-file',
      'deploy-staging'
    ])
    expect(svc.listCapabilities({ riskTier: 'R0' }).map((c) => c.action)).toEqual([
      'read-repo',
      'run-tests'
    ])
    expect(svc.listCapabilities({ riskTier: 'R4' })).toEqual([])
  })
})

describe('Capability — audit', () => {
  it("audit action 'grant' subjectType 'capability' subjectId capabilityId qua listAuditEvents", async () => {
    const svc = await import('./company-capability')
    const record = svc.registerCapability({
      capabilityId: 'read-repo',
      action: 'read-repo',
      resourceType: 'repo',
      riskTier: 'R0',
      actor: 'seed-bot'
    })

    const events = svc.listAuditEvents('capability', 'read-repo')
    expect(events).toHaveLength(1)
    const ev = events[0]
    expect(ev.action).toBe('grant')
    expect(ev.actor).toBe('seed-bot')
    expect(ev.subjectType).toBe('capability')
    expect(ev.subjectId).toBe('read-repo')
    expect(ev.beforeJson).toBeNull()
    expect(JSON.parse(ev.afterJson ?? '{}')).toEqual(record)
  })
})

describe('Migration v19 — company_capabilities', () => {
  it('mở DB mới: đủ bảng + index; chạy migration lần 2 → no-op, dữ liệu giữ nguyên', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo010b-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name = 'company_capabilities')
                OR (type='index' AND name = 'idx_company_capabilities_tier')
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual(['company_capabilities', 'idx_company_capabilities_tier'])

      db1
        .prepare(
          `INSERT INTO company_capabilities (capability_id, action, resource_type, risk_tier, description, created_at, updated_at)
           VALUES ('mig-cap', 'mig-action', 'repo', 'R0', NULL, 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2
          .prepare('SELECT action, risk_tier FROM company_capabilities WHERE capability_id = ?')
          .get('mig-cap')
      ).toEqual({ action: 'mig-action', risk_tier: 'R0' })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 19').get()).toEqual(
        {
          version: 19
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
