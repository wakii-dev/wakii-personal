// BO-010B seed tests — 12 capability §17.3, idempotent, fail-safe.
// Pattern BO-010A company-skill-migration.test.ts: report counts, KHÔNG
// assert DB qua appendLine (val nuốt write), DB lỗi qua inject seam.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_capabilities').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

const TWELVE_ACTIONS = [
  'read-repo',
  'edit-file',
  'run-tests',
  'install-dependency',
  'push-branch',
  'create-pr',
  'merge-pr',
  'deploy-staging',
  'deploy-production',
  'read-secrets',
  'change-permission-grants',
  'modify-policy-engine'
]

describe('seedDefaults', () => {
  it('lần 1 → seeded 12 / skipped 0 / failures rỗng; đủ 12 action đúng tier §17.3', async () => {
    const seed = await import('./company-capability-seed')
    const svc = await import('./company-capability')

    const r1 = seed.seedDefaults()
    expect(r1.seeded).toBe(12)
    expect(r1.skippedExisting).toBe(0)
    expect(r1.failures).toEqual([])

    expect(
      svc
        .listCapabilities()
        .map((c) => c.action)
        .sort()
    ).toEqual([...TWELVE_ACTIONS].sort())
    // Tier spot-check theo bảng §17.3 (đủ 5 tier có mặt)
    expect(svc.getCapabilityByAction('read-repo')?.riskTier).toBe('R0')
    expect(svc.getCapabilityByAction('run-tests')?.riskTier).toBe('R0')
    expect(svc.getCapabilityByAction('edit-file')?.riskTier).toBe('R1')
    expect(svc.getCapabilityByAction('push-branch')?.riskTier).toBe('R2')
    expect(svc.getCapabilityByAction('deploy-production')?.riskTier).toBe('R3')
    expect(svc.getCapabilityByAction('modify-policy-engine')?.riskTier).toBe('R4')
    // resourceType mapping
    expect(svc.getCapabilityByAction('read-repo')?.resourceType).toBe('repo')
    expect(svc.getCapabilityByAction('edit-file')?.resourceType).toBe('worktree')
    expect(svc.getCapabilityByAction('push-branch')?.resourceType).toBe('branch')
    expect(svc.getCapabilityByAction('deploy-staging')?.resourceType).toBe('environment')
    expect(svc.getCapabilityByAction('read-secrets')?.resourceType).toBe('secret')
    expect(svc.getCapabilityByAction('change-permission-grants')?.resourceType).toBe('policy')
  })

  it('lần 2 → seeded 0 / skipped 12 (idempotent); getCapabilityByAction(read-repo) non-null', async () => {
    const seed = await import('./company-capability-seed')
    const svc = await import('./company-capability')

    seed.seedDefaults()
    const r2 = seed.seedDefaults()
    expect(r2.seeded).toBe(0)
    expect(r2.skippedExisting).toBe(12)
    expect(r2.failures).toEqual([])
    expect(svc.getCapabilityByAction('read-repo')).not.toBeNull()
  })

  it('audit grant actor = system (registry bootstrap, không phải user mutation)', async () => {
    const seed = await import('./company-capability-seed')
    const svc = await import('./company-capability')

    seed.seedDefaults()
    const events = svc.listAuditEvents('capability', 'read-repo')
    expect(events).toHaveLength(1)
    expect(events[0].actor).toBe('system')
    expect(events[0].action).toBe('grant')
  })

  it('registerCapability throw (DB lỗi) → catch, failures đủ 12, KHÔNG crash (inject seam)', async () => {
    const seed = await import('./company-capability-seed')
    // Inject seam thay vi.mock: seed nhận deps {get, register} (pattern
    // company-skill-migration Deps) — simulate service layer nổ.
    const r = seed.seedDefaults({
      get: () => null,
      register: () => {
        throw new Error('boom: team-chat DB không mở được')
      }
    })
    expect(r.seeded).toBe(0)
    expect(r.skippedExisting).toBe(0)
    expect(r.failures).toHaveLength(12)
    expect(r.failures[0]).toEqual({
      capabilityId: 'read-repo',
      reason: expect.stringContaining('boom')
    })
  })

  it('seed 1 capability bị revoke giữa 2 lần → lần sau re-seed đúng 1 (insert-or-skip theo capability_id)', async () => {
    const seed = await import('./company-capability-seed')
    const svc = await import('./company-capability')

    seed.seedDefaults()
    svc.revokeCapability('run-tests', { actor: 'test' })
    const r2 = seed.seedDefaults()
    expect(r2.seeded).toBe(1)
    expect(r2.skippedExisting).toBe(11)
    expect(svc.getCapabilityByAction('run-tests')).not.toBeNull()
  })
})
