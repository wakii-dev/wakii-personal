// BO-011 acceptance tests — company_permission_grants (plan §7.2, §17.2,
// §17.4). DB thật pattern company-capability.test.ts + FK setup pattern
// company-bot-skill.test.ts (bot registry + capability là FK cha).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// Dọn children-first: grants (v20) → capabilities (v19) → registry (v14) +
// audit. FK PRAGMA ON — cha tồn tại mới seed lại được.
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_permission_grants').run()
    db.prepare('DELETE FROM company_capabilities').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    return true
  }, false)
})

async function seedParents(): Promise<void> {
  const reg = await import('./company-bot-registry')
  const cap = await import('./company-capability')
  reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
  cap.registerCapability({
    capabilityId: 'read-repo',
    action: 'read-repo',
    resourceType: 'repo',
    riskTier: 'R0',
    actor: 'seed'
  })
}

describe('PermissionGrant — grant/read round-trip', () => {
  it('grantPermission ok → record + audit row subject_type permission_grant', async () => {
    await seedParents()
    const svc = await import('./company-permission-grant')

    const granted = svc.grantPermission({
      botId: 'b1',
      capabilityId: 'read-repo',
      scope: { projectId: 'proj-1', environment: 'production' },
      grantedBy: 'ceo',
      reason: 'seed grant',
      policyVersion: 'v1',
      expiresAt: 123456,
      actor: 'ceo'
    })
    expect(granted.botId).toBe('b1')
    expect(granted.capabilityId).toBe('read-repo')
    expect(granted.scope).toEqual({ projectId: 'proj-1', environment: 'production' })
    expect(granted.grantedBy).toBe('ceo')
    expect(granted.reason).toBe('seed grant')
    expect(granted.policyVersion).toBe('v1')
    expect(granted.status).toBe('active')
    expect(granted.expiresAt).toBe(123456)
    expect(granted.createdAt).toBeGreaterThan(0)
    expect(granted.updatedAt).toBe(granted.createdAt)

    expect(svc.getPermissionGrant(granted.grantId)).toEqual(granted)

    const reg = await import('./company-bot-registry')
    const events = reg.listAuditEvents('permission_grant', granted.grantId)
    const grantEvent = events.find((e) => e.action === 'permission_grant.granted')
    expect(grantEvent).toBeDefined()
    expect(grantEvent?.actor).toBe('ceo')
    expect(grantEvent?.beforeJson).toBeNull()
    expect(JSON.parse(grantEvent?.afterJson ?? '{}')).toEqual(granted)
  })

  it('self-grant grantedBy === botId → throw (§17.4)', async () => {
    await seedParents()
    const svc = await import('./company-permission-grant')
    expect(() =>
      svc.grantPermission({
        botId: 'b1',
        capabilityId: 'read-repo',
        grantedBy: 'b1',
        reason: 'tự cấp',
        policyVersion: 'v1',
        actor: 'b1'
      })
    ).toThrow(/không tự grant|không tự grant cho chính mình/)
  })

  it('capability không tồn tại → throw (grant mồ côi = data rác)', async () => {
    await seedParents()
    const svc = await import('./company-permission-grant')
    expect(() =>
      svc.grantPermission({
        botId: 'b1',
        capabilityId: 'ghost-cap',
        grantedBy: 'ceo',
        reason: 'rác',
        policyVersion: 'v1',
        actor: 'ceo'
      })
    ).toThrow(/ghost-cap/)
  })

  it('scope default {} → DB lưu JSON "{}", parse về object rỗng', async () => {
    await seedParents()
    const svc = await import('./company-permission-grant')
    const granted = svc.grantPermission({
      botId: 'b1',
      capabilityId: 'read-repo',
      grantedBy: 'ceo',
      reason: 'seed',
      policyVersion: 'v1',
      actor: 'ceo'
    })
    expect(granted.scope).toEqual({})
    const raw = withTeamDbVal(
      (db) =>
        (
          db
            .prepare('SELECT scope FROM company_permission_grants WHERE grant_id = ?')
            .get(granted.grantId) as { scope: string }
        ).scope,
      ''
    )
    expect(raw).toBe('{}')
  })

  it('validate: policyVersion rỗng / reason rỗng / botId rỗng → throw', async () => {
    await seedParents()
    const svc = await import('./company-permission-grant')
    expect(() =>
      svc.grantPermission({
        botId: 'b1',
        capabilityId: 'read-repo',
        grantedBy: 'ceo',
        reason: 'seed',
        policyVersion: '  ',
        actor: 'ceo'
      })
    ).toThrow(/policyVersion/)
    expect(() =>
      svc.grantPermission({
        botId: 'b1',
        capabilityId: 'read-repo',
        grantedBy: 'ceo',
        reason: '',
        policyVersion: 'v1',
        actor: 'ceo'
      })
    ).toThrow(/reason/)
    expect(() =>
      svc.grantPermission({
        botId: '',
        capabilityId: 'read-repo',
        grantedBy: 'ceo',
        reason: 'seed',
        policyVersion: 'v1',
        actor: 'ceo'
      })
    ).toThrow(/botId/)
  })
})

describe('PermissionGrant — revoke', () => {
  it('revokeGrant → status revoked + audit before/after; revoke ghost → throw', async () => {
    await seedParents()
    const svc = await import('./company-permission-grant')
    const granted = svc.grantPermission({
      botId: 'b1',
      capabilityId: 'read-repo',
      grantedBy: 'ceo',
      reason: 'seed',
      policyVersion: 'v1',
      actor: 'ceo'
    })

    const revoked = svc.revokeGrant(granted.grantId, { actor: 'ceo' })
    expect(revoked.status).toBe('revoked')
    expect(revoked.grantId).toBe(granted.grantId)
    expect(svc.getPermissionGrant(granted.grantId)?.status).toBe('revoked')

    const reg = await import('./company-bot-registry')
    const events = reg.listAuditEvents('permission_grant', granted.grantId)
    const revokeEvent = events.find((e) => e.action === 'permission_grant.revoked')
    expect(revokeEvent).toBeDefined()
    expect(JSON.parse(revokeEvent?.beforeJson ?? '{}')).toEqual(granted)
    expect(JSON.parse(revokeEvent?.afterJson ?? '{}')).toMatchObject({ status: 'revoked' })

    expect(() => svc.revokeGrant('ghost-grant', { actor: 'ceo' })).toThrow(/ghost-grant/)
  })
})

describe('PermissionGrant — list', () => {
  it('listPermissionGrants filter botId/capabilityId, ORDER BY created_at; get null khi thiếu', async () => {
    await seedParents()
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-permission-grant')
    reg.registerBot({ botId: 'b2', source: 'native', actor: 'seed' })
    reg.registerBot({ botId: 'b3', source: 'native', actor: 'seed' })

    const g1 = svc.grantPermission({
      botId: 'b1',
      capabilityId: 'read-repo',
      grantedBy: 'ceo',
      reason: 'g1',
      policyVersion: 'v1',
      actor: 'ceo'
    })
    const g2 = svc.grantPermission({
      botId: 'b2',
      capabilityId: 'read-repo',
      grantedBy: 'ceo',
      reason: 'g2',
      policyVersion: 'v1',
      actor: 'ceo'
    })

    expect(svc.listPermissionGrants({ botId: 'b1' }).map((g) => g.grantId)).toEqual([g1.grantId])
    expect(svc.listPermissionGrants({ botId: 'b2' }).map((g) => g.grantId)).toEqual([g2.grantId])
    expect(svc.listPermissionGrants({ botId: 'b3' })).toEqual([])
    const all = svc.listPermissionGrants()
    expect(all.map((g) => g.grantId)).toEqual([g1.grantId, g2.grantId])
    expect(svc.listPermissionGrants({ capabilityId: 'read-repo' })).toHaveLength(2)
    expect(svc.getPermissionGrant('ghost')).toBeNull()
  })
})

describe('Migration v20 — permission grants + approvals', () => {
  it('mở DB mới: đủ bảng + 3 index; chạy migration lần 2 → no-op, dữ liệu giữ nguyên', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo011-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name IN ('company_permission_grants', 'company_approvals'))
                OR (type='index' AND name IN ('idx_company_permission_grants_bot',
                    'idx_company_permission_grants_capability', 'idx_company_approvals_requester'))
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual([
        'company_approvals',
        'company_permission_grants',
        'idx_company_approvals_requester',
        'idx_company_permission_grants_bot',
        'idx_company_permission_grants_capability'
      ])

      // FK parents trước (registry v14 → capability v19)
      db1
        .prepare(
          `INSERT INTO company_bot_registry (bot_id, identity_ref, source, created_at, updated_at)
           VALUES ('mig-bot', 'mig-identity', 'native', 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_capabilities (capability_id, action, resource_type, risk_tier, description, created_at, updated_at)
           VALUES ('mig-cap', 'mig-action', 'repo', 'R0', NULL, 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_permission_grants
             (grant_id, bot_id, capability_id, scope, granted_by, reason, policy_version, status, expires_at, created_at, updated_at)
           VALUES ('mig-grant', 'mig-bot', 'mig-cap', '{}', 'mig-ceo', 'mig', 'v1', 'active', NULL, 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_approvals
             (approval_id, requester, action, resource, decision, approver, reason, evidence_ref, created_at, updated_at)
           VALUES ('mig-appr', 'mig-bot', 'mig-action', 'repo:main', 'pending', NULL, NULL, NULL, 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2
          .prepare(
            'SELECT grant_id, status, scope FROM company_permission_grants WHERE grant_id = ?'
          )
          .get('mig-grant')
      ).toEqual({ grant_id: 'mig-grant', status: 'active', scope: '{}' })
      expect(
        db2
          .prepare('SELECT decision, approver FROM company_approvals WHERE approval_id = ?')
          .get('mig-appr')
      ).toEqual({ decision: 'pending', approver: null })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 20').get()).toEqual(
        {
          version: 20
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
