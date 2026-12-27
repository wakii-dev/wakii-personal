// BO-011 acceptance tests — Policy Engine authorize() fail-closed (plan
// §5.1, §17.4). Fake deps injected (pattern company-capability-seed.ts —
// KHÔNG vi.mock, KHÔNG DB): capability registry + grants list là seam, test
// tự nấu state. Fence: unknown KHÔNG BAO GIỜ là allow (§17.4).
import { describe, expect, it } from 'vitest'
import { createPolicyEngine, POLICY_ENGINE_ID, scopeMatches } from './company-policy-engine'
import type { CompanyCapabilityRecord } from '../../shared/company/company-capability-types'
import type { PermissionGrant } from '../../shared/company/company-policy-types'

const NOW = 1_000_000

function cap(riskTier: CompanyCapabilityRecord['riskTier']): CompanyCapabilityRecord {
  return {
    capabilityId: 'cap-1',
    action: 'edit-file',
    resourceType: 'worktree',
    riskTier,
    description: null,
    createdAt: 1,
    updatedAt: 1
  }
}

function grant(overrides: Partial<PermissionGrant> = {}): PermissionGrant {
  return {
    grantId: 'g1',
    botId: 'bot-1',
    capabilityId: 'cap-1',
    scope: {},
    grantedBy: 'ceo',
    reason: 'seed',
    policyVersion: 'v1',
    status: 'active',
    expiresAt: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

describe('PolicyEngine authorize — fail-closed', () => {
  it('capability không đăng ký → unknown, effect ≠ allow (§17.4)', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => null,
      listPermissionGrantsForBot: () => []
    })
    const decision = engine.authorize('edit-file', 'bot-1')
    expect(decision.effect).toBe('unknown')
    expect(decision.effect).not.toBe('allow')
  })

  it('getCapabilityByAction throw → unknown (deps lỗi ≠ allow)', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => {
        throw new Error('db nổ')
      },
      listPermissionGrantsForBot: () => []
    })
    expect(engine.authorize('edit-file', 'bot-1').effect).toBe('unknown')
  })

  it('listPermissionGrantsForBot throw → unknown', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R0'),
      listPermissionGrantsForBot: () => {
        throw new Error('db nổ')
      }
    })
    expect(engine.authorize('edit-file', 'bot-1').effect).toBe('unknown')
  })

  it('action rỗng / actorBotId rỗng → throw (validate fail-loud)', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R0'),
      listPermissionGrantsForBot: () => []
    })
    expect(() => engine.authorize('  ', 'bot-1')).toThrow(/action/)
    expect(() => engine.authorize('edit-file', ' ')).toThrow(/actorBotId/)
  })
})

describe('PolicyEngine authorize — allow', () => {
  it('grant active scope trống + ctx trống → allow + policyId + scope JSON', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R1'),
      listPermissionGrantsForBot: () => [grant()]
    })
    const decision = engine.authorize('edit-file', 'bot-1', { now: NOW })
    expect(decision).toEqual({
      effect: 'allow',
      policyId: POLICY_ENGINE_ID,
      scope: '{}'
    })
  })

  it('grant match ĐẦU TIÊN thắng khi nhiều grant hợp lệ', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R1'),
      listPermissionGrantsForBot: () => [
        grant({ grantId: 'g-first', scope: { projectId: 'p1' } }),
        grant({ grantId: 'g-second', scope: { repository: 'r2' } })
      ]
    })
    const decision = engine.authorize('edit-file', 'bot-1', {
      projectId: 'p1',
      repository: 'r2',
      now: NOW
    })
    expect(decision.effect).toBe('allow')
    if (decision.effect === 'allow') {
      expect(decision.scope).toBe(JSON.stringify({ projectId: 'p1' }))
    }
  })
})

describe('PolicyEngine authorize — deny theo grant state', () => {
  it('grant expiresAt < now → deny (read-time expiry §17.4)', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R0'),
      listPermissionGrantsForBot: () => [grant({ expiresAt: NOW - 1 })]
    })
    const decision = engine.authorize('edit-file', 'bot-1', { now: NOW })
    expect(decision.effect).toBe('deny')
    if (decision.effect === 'deny') {
      expect(decision.reason).toMatch(/bot-1/)
      expect(decision.reason).toMatch(/hết hạn/)
    }
  })

  it('grant revoked → deny', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R0'),
      listPermissionGrantsForBot: () => [grant({ status: 'revoked' })]
    })
    const decision = engine.authorize('edit-file', 'bot-1', { now: NOW })
    expect(decision.effect).toBe('deny')
    if (decision.effect === 'deny') {
      expect(decision.reason).toMatch(/revoked/)
    }
  })

  it('grant status expired → deny', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R0'),
      listPermissionGrantsForBot: () => [grant({ status: 'expired' })]
    })
    expect(engine.authorize('edit-file', 'bot-1', { now: NOW }).effect).toBe('deny')
  })
})

describe('PolicyEngine authorize — riskTier routing', () => {
  function engineFor(riskTier: CompanyCapabilityRecord['riskTier']) {
    return createPolicyEngine({
      getCapabilityByAction: () => cap(riskTier),
      listPermissionGrantsForBot: () => []
    })
  }

  it('R3 không grant → approval_required approverRole head (§5.2)', () => {
    const decision = engineFor('R3').authorize('edit-file', 'bot-1', { now: NOW })
    expect(decision).toMatchObject({ effect: 'approval_required', approverRole: 'head' })
  })

  it('R4 không grant → approval_required approverRole owner (§5.2)', () => {
    const decision = engineFor('R4').authorize('edit-file', 'bot-1', { now: NOW })
    expect(decision).toMatchObject({ effect: 'approval_required', approverRole: 'owner' })
  })

  it('R0/R1/R2 không grant → deny nêu botId + action', () => {
    for (const tier of ['R0', 'R1', 'R2'] as const) {
      const decision = engineFor(tier).authorize('edit-file', 'bot-1', { now: NOW })
      expect(decision.effect).toBe('deny')
      if (decision.effect === 'deny') {
        expect(decision.reason).toMatch(/bot-1/)
        expect(decision.reason).toMatch(/edit-file/)
      }
    }
  })
})

describe('PolicyEngine authorize — scope mismatch → deny', () => {
  it('scope.projectId mismatch + ctx thiếu projectId → deny', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R1'),
      listPermissionGrantsForBot: () => [grant({ scope: { projectId: 'proj-a' } })]
    })
    expect(engine.authorize('edit-file', 'bot-1', { projectId: 'proj-b', now: NOW }).effect).toBe(
      'deny'
    )
    expect(engine.authorize('edit-file', 'bot-1', { now: NOW }).effect).toBe('deny')
  })

  it('environment mismatch → deny', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R1'),
      listPermissionGrantsForBot: () => [grant({ scope: { environment: 'production' } })]
    })
    expect(
      engine.authorize('edit-file', 'bot-1', { environment: 'staging', now: NOW }).effect
    ).toBe('deny')
    expect(engine.authorize('edit-file', 'bot-1', { now: NOW }).effect).toBe('deny')
  })

  it('environment match → allow', () => {
    const engine = createPolicyEngine({
      getCapabilityByAction: () => cap('R1'),
      listPermissionGrantsForBot: () => [grant({ scope: { environment: 'production' } })]
    })
    expect(
      engine.authorize('edit-file', 'bot-1', { environment: 'production', now: NOW }).effect
    ).toBe('allow')
  })
})

describe('scopeMatches — branchPattern + pathPrefixes + undefined dims', () => {
  it("branchPattern 'ticket-*' + branch 'ticket-123' → true; 'main' → false; branch thiếu → false", () => {
    expect(scopeMatches({ branchPattern: 'ticket-*' }, { branch: 'ticket-123' })).toBe(true)
    expect(scopeMatches({ branchPattern: 'ticket-*' }, { branch: 'main' })).toBe(false)
    expect(scopeMatches({ branchPattern: 'ticket-*' }, {})).toBe(false)
  })

  it("branchPattern '*' → true mọi branch (kể cả branch thiếu)", () => {
    expect(scopeMatches({ branchPattern: '*' }, { branch: 'main' })).toBe(true)
    expect(scopeMatches({ branchPattern: '*' }, {})).toBe(true)
  })

  it('branchPattern exact (không dấu *) → chỉ branch y hệt', () => {
    expect(scopeMatches({ branchPattern: 'main' }, { branch: 'main' })).toBe(true)
    expect(scopeMatches({ branchPattern: 'main' }, { branch: 'maintenance' })).toBe(false)
  })

  it("pathPrefixes ['src/'] + paths ['src/a.ts'] → true; paths ['pkg.json'] → false; paths thiếu → false", () => {
    expect(scopeMatches({ pathPrefixes: ['src/'] }, { paths: ['src/a.ts'] })).toBe(true)
    expect(scopeMatches({ pathPrefixes: ['src/'] }, { paths: ['pkg.json'] })).toBe(false)
    expect(scopeMatches({ pathPrefixes: ['src/'] }, {})).toBe(false)
  })

  it('pathPrefixes nhiều prefix: path khớp prefix BẤT KỲ; mọi path phải khớp một', () => {
    expect(
      scopeMatches({ pathPrefixes: ['src/', 'docs/'] }, { paths: ['src/a.ts', 'docs/b.md'] })
    ).toBe(true)
    expect(
      scopeMatches({ pathPrefixes: ['src/', 'docs/'] }, { paths: ['src/a.ts', 'pkg.json'] })
    ).toBe(false)
    expect(scopeMatches({ pathPrefixes: ['src/'] }, { paths: [] })).toBe(false)
  })

  it('dimension undefined → true mọi ctx chiều đó (không ràng buộc)', () => {
    expect(scopeMatches({}, { projectId: 'x', repository: 'y', branch: 'z' })).toBe(true)
    expect(scopeMatches({}, {})).toBe(true)
  })
})
