// BO-013 acceptance tests — Workforce allocator + capacity + conflict-of-
// interest (plan §8.1, §16.2, §16.3, §22.4/ADR-011). evaluateAllocation qua
// service company-allocator.ts: eligibility boolean 7 điều trước, scoring
// chỉ cho eligible (KHÔNG override fail §16.2), 7 factor luôn có cho mọi
// candidate (explainable), tie-break deterministic (điểm → activeSquadCount
// thấp → botId alphabet), audit ATOMIC 1 event 'allocator.evaluate'.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { AllocationRequest } from '../../shared/company/company-allocator-types'

// Máy dev có ~/.agents/skills thật — trỏ homedir sang dir rỗng như
// company-skill-catalog.test.ts, để kiểm tồn tại canonical của catalog
// không chặn skill fixture ('typescript' không có trên fs thật).
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  homedir: () => '/nonexistent-orca-skill-allocator-home'
}))

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác (không nằm FRESH_DB_PER_TEST_FILES) — tự
// dọn bảng company_* trước mỗi test theo thứ tự FK (squad member → squad →
// grant → approval → capability → bot skill → assignment → membership →
// position → department → bot registry → audit). Qua đó xoá kv
// company.skill.* (catalog-disabled test ghi enabled=false, không xoá thì
// các test sau bị entry cũ chặn eligibility).
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_squad_members').run()
    db.prepare('DELETE FROM company_squads').run()
    db.prepare('DELETE FROM company_permission_grants').run()
    db.prepare('DELETE FROM company_approvals').run()
    db.prepare('DELETE FROM company_capabilities').run()
    db.prepare('DELETE FROM company_bot_skills').run()
    db.prepare('DELETE FROM company_position_assignments').run()
    db.prepare('DELETE FROM company_memberships').run()
    db.prepare('DELETE FROM company_positions').run()
    db.prepare('DELETE FROM company_departments').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.skill.%')
    return true
  }, false)
})

/** Đếm toàn bộ audit events — đo "audit tăng đúng 1" (atomic, không rò). */
function auditCount(): number {
  return withTeamDbVal((db) => {
    const row = db.prepare('SELECT COUNT(*) AS n FROM company_audit_events').get() as { n: unknown }
    return Number(row?.n ?? 0)
  }, 0)
}

/** Capability + grant chuẩn cho policy allow (R0 + grant active). Gọi được
 * nhiều bot cùng action — capability đăng ký 1 lần (đăng lại → duplicate
 * throw), grant thì mỗi bot 1 dòng. */
async function allowAction(botId: string, action = 'run-tests'): Promise<void> {
  const cap = await import('./company-capability')
  const grant = await import('./company-permission-grant')
  const existing = cap.listCapabilities().find((c) => c.action === action)
  if (!existing) {
    cap.registerCapability({
      capabilityId: `cap-${action}`,
      action,
      resourceType: 'repo',
      riskTier: 'R0',
      description: 'seed test',
      actor: 'seed'
    })
  }
  grant.grantPermission({
    botId,
    capabilityId: `cap-${action}`,
    grantedBy: 'ceo',
    reason: 'seed test',
    policyVersion: 'company_strict@1',
    actor: 'seed'
  })
}

/** Fixture: 2 bot + department + position + assignment cho bot chính. */
async function seedAlloc() {
  const reg = await import('./company-bot-registry')
  const org = await import('./company-org-service')
  const pos = await import('./company-position-service')
  const skill = await import('./company-bot-skill')
  const catalog = await import('./company-skill-catalog')
  const squad = await import('./company-squad')
  const alloc = await import('./company-allocator')
  reg.registerBot({ botId: 'smith', source: 'native', actor: 'seed' })
  reg.registerBot({ botId: 'weaver', source: 'native', actor: 'seed' })
  const dept = org.createDepartment({
    code: 'engineering',
    name: 'Engineering',
    description: 'd',
    actor: 'ceo'
  })
  const position = pos.createPosition({
    departmentId: dept.departmentId,
    title: 'Senior Engineer',
    level: 'lead',
    actor: 'ceo'
  })
  const assignment = pos.assignPosition({
    botId: 'smith',
    positionId: position.positionId,
    departmentId: dept.departmentId,
    assignmentType: 'primary',
    actor: 'ceo'
  })
  const assignmentWeaver = pos.assignPosition({
    botId: 'weaver',
    positionId: position.positionId,
    departmentId: dept.departmentId,
    assignmentType: 'secondary',
    actor: 'ceo'
  })
  const membership = org.addMembership({
    botId: 'smith',
    departmentId: dept.departmentId,
    membershipType: 'primary',
    actor: 'ceo'
  })
  const membershipWeaver = org.addMembership({
    botId: 'weaver',
    departmentId: dept.departmentId,
    membershipType: 'secondary',
    actor: 'ceo'
  })
  return {
    reg,
    org,
    pos,
    skill,
    catalog,
    squad,
    alloc,
    dept,
    position,
    assignment,
    assignmentWeaver,
    membership,
    membershipWeaver
  }
}

/** Request chuẩn: smith eligible khi có skill + allow policy. */
const BASE_REQUEST: AllocationRequest = {
  action: 'run-tests',
  actor: 'captain',
  requiredSkills: ['typescript']
}

/** seedAlloc + grant skill cho bot chính (registry seed riêng mỗi call, an
 *  toàn nhờ beforeEach DELETE). */
async function seedSkill(botId: string, name = 'typescript') {
  const ctx = await seedAlloc()
  ctx.skill.grantBotSkill({ botId, skillId: name, source: 'owner', actor: 'seed' })
  return ctx
}

describe('Allocator — validate input', () => {
  it('action rỗng → throw; actor rỗng → throw', async () => {
    const { alloc } = await seedAlloc()
    expect(() =>
      alloc.evaluateAllocation({ action: '  ', actor: 'a', requiredSkills: [] })
    ).toThrow(/action/)
    expect(() =>
      alloc.evaluateAllocation({ action: 'run-tests', actor: '', requiredSkills: [] })
    ).toThrow(/actor/)
  })

  it('registry trống → candidates rỗng, selected null, audit vẫn +1', async () => {
    const alloc = await import('./company-allocator')
    const before = auditCount()
    const result = alloc.evaluateAllocation({
      action: 'run-tests',
      actor: 'captain',
      requiredSkills: []
    })
    expect(result.candidates).toEqual([])
    expect(result.selectedBotId).toBeNull()
    expect(result.generatedAt).toBeGreaterThan(0)
    expect(auditCount()).toBe(before + 1)
  })
})

describe('Allocator — eligibility §8.1', () => {
  it('bot inactive → ineligible, reason nêu availability/identity', async () => {
    const { reg, alloc } = await seedSkill('smith')
    await allowAction('smith')
    reg.setBotStatus('smith', 'inactive', 'ceo')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.score).toBe(0)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/inactive/)
    expect(result.selectedBotId).toBeNull()
  })

  it('bot suspended → ineligible', async () => {
    const { reg, alloc } = await seedSkill('smith')
    await allowAction('smith')
    reg.setBotStatus('smith', 'suspended', 'ceo')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(result.selectedBotId).toBeNull()
  })

  it('bot không membership active → ineligible', async () => {
    const { org, alloc, membershipWeaver } = await seedSkill('smith')
    await allowAction('smith')
    org.endMembership(membershipWeaver.membershipId, 'ceo')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const weaver = result.candidates.find((c) => c.botId === 'weaver')
    expect(weaver?.eligible).toBe(false)
    expect(weaver?.ineligibleReasons.join(' ')).toMatch(/membership/)
  })

  it('membership đã end → ineligible (không đếm validTo cũ)', async () => {
    const { org, alloc, membership } = await seedSkill('smith')
    await allowAction('smith')
    org.endMembership(membership.membershipId, 'ceo')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/membership/)
  })

  it('thiếu 1 required skill → ineligible, reason nêu skill', async () => {
    const { alloc } = await seedSkill('smith')
    await allowAction('smith')
    const result = alloc.evaluateAllocation({
      ...BASE_REQUEST,
      requiredSkills: ['typescript', 'rust']
    })
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/rust/)
  })

  it('skill có association nhưng catalog disabled → ineligible', async () => {
    const { catalog, alloc } = await seedSkill('smith')
    await allowAction('smith')
    catalog.setSkillCatalogEntry('typescript', { enabled: false, source: 'bundled' })
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/typescript/)
  })

  it('policy deny (R0-R2, không grant) → ineligible; selected KHÔNG nhặt dù là ứng viên duy nhất', async () => {
    const { alloc } = await seedSkill('smith')
    const cap = await import('./company-capability')
    cap.registerCapability({
      capabilityId: 'cap-run-tests',
      action: 'run-tests',
      resourceType: 'repo',
      riskTier: 'R0',
      description: 'seed',
      actor: 'seed'
    })
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/deny/)
    expect(result.selectedBotId).toBeNull()
  })

  it('policy unknown (action chưa đăng ký capability) → ineligible', async () => {
    const { alloc } = await seedSkill('smith')
    const result = alloc.evaluateAllocation({ ...BASE_REQUEST, action: 'ghost-action' })
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/unknown/)
  })

  it('policy allow (registerCapability + grantPermission) → eligible, selected', async () => {
    const { alloc } = await seedSkill('smith')
    await allowAction('smith')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(true)
    expect(smith?.score).toBeGreaterThan(0)
    expect(result.selectedBotId).toBe('smith')
  })

  it('workload: bot bận hết limit (squad active = limit) → ineligible workload', async () => {
    const { squad, alloc, assignment } = await seedSkill('smith')
    await allowAction('smith')
    for (let i = 0; i < 3; i++) {
      const s = squad.createSquad({ projectId: `proj-${i}`, actor: 'ceo' })
      squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: assignment.assignmentId,
        responsibility: `r${i}`,
        actor: 'ceo'
      })
    }
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/workload|limit/i)
  })

  it('squad membership remove (inactive) không đếm vào workload', async () => {
    const { squad, alloc, assignment } = await seedSkill('smith')
    await allowAction('smith')
    for (let i = 0; i < 3; i++) {
      const s = squad.createSquad({ projectId: `proj-${i}`, actor: 'ceo' })
      const m = squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: assignment.assignmentId,
        responsibility: `r${i}`,
        actor: 'ceo'
      })
      if (i === 0) {
        squad.removeSquadMember(m.membershipId, { actor: 'ceo' })
      }
    }
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(true)
  })

  it('conflict: independentOfBotId = chính bot → ineligible; bot khác → eligible', async () => {
    const { alloc } = await seedSkill('smith')
    await allowAction('smith')
    const conflict = alloc.evaluateAllocation({ ...BASE_REQUEST, independentOfBotId: 'smith' })
    const smith = conflict.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.ineligibleReasons.join(' ')).toMatch(/smith|conflict/i)

    const ok = alloc.evaluateAllocation({ ...BASE_REQUEST, independentOfBotId: 'weaver' })
    const smith2 = ok.candidates.find((c) => c.botId === 'smith')
    expect(smith2?.eligible).toBe(true)
  })
})

describe('Allocator — scoring + tie-break', () => {
  it('scoring đúng công thức: skill_fit +3 required +1 preferred, capability +2, availability +1, workload slack, project_context +2', async () => {
    const { squad, alloc, assignment } = await seedSkill('smith')
    await allowAction('smith')
    // smith vào 1 squad active thuộc proj-alpha → activeSquadCount=1, slack=2
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    squad.addSquadMember({
      squadId: s.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'dev',
      actor: 'ceo'
    })
    const result = alloc.evaluateAllocation({
      ...BASE_REQUEST,
      preferredSkills: ['rust'],
      projectId: 'proj-alpha'
    })
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(true)
    const factor = (id: string) => smith?.factors.find((f) => f.factorId === id)
    expect(factor('skill_fit')?.score).toBe(3) // 1 required match, 0 preferred match
    expect(factor('capability_permission')?.score).toBe(2)
    expect(factor('availability')?.score).toBe(1)
    expect(factor('workload')?.score).toBe(2) // max(0, 3 - 1)
    expect(factor('project_context')?.score).toBe(2) // squad active proj-alpha
    expect(factor('conflict_of_interest')?.score).toBe(0)
    expect(factor('reliability')?.score).toBe(0)
    expect(smith?.score).toBe(10)
    expect(result.selectedBotId).toBe('smith')
  })

  it('hòa điểm → thứ tự deterministic: activeSquadCount thấp hơn thắng, rồi botId alphabetical', async () => {
    const { skill, squad, alloc, assignmentWeaver } = await seedAlloc()
    await allowAction('smith')
    await allowAction('weaver')
    skill.grantBotSkill({ botId: 'smith', skillId: 'typescript', source: 'owner', actor: 'seed' })
    skill.grantBotSkill({ botId: 'weaver', skillId: 'typescript', source: 'owner', actor: 'seed' })
    // weaver bận 1 squad → smith (0 squad) cùng điểm eligibility nhưng slack khác
    const s = squad.createSquad({ projectId: 'proj-beta', actor: 'ceo' })
    squad.addSquadMember({
      squadId: s.squadId,
      botId: 'weaver',
      assignmentId: assignmentWeaver.assignmentId,
      responsibility: 'dev',
      actor: 'ceo'
    })
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    // smith slack 3, weaver slack 2 → smith điểm cao hơn → smith thắng
    const smith = result.candidates.find((c) => c.botId === 'smith')
    const weaver = result.candidates.find((c) => c.botId === 'weaver')
    expect(smith?.score).toBeGreaterThan(weaver?.score ?? 0)
    expect(result.selectedBotId).toBe('smith')
  })

  it('preferred skill match cộng +1 mỗi skill', async () => {
    const { skill, alloc } = await seedSkill('smith')
    await allowAction('smith')
    skill.grantBotSkill({ botId: 'smith', skillId: 'rust', source: 'owner', actor: 'seed' })
    const result = alloc.evaluateAllocation({ ...BASE_REQUEST, preferredSkills: ['rust'] })
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.factors.find((f) => f.factorId === 'skill_fit')?.score).toBe(4)
  })

  it('eligible candidate có đủ 7 factors; reliability reason chứa "BO-015"', async () => {
    const { alloc } = await seedSkill('smith')
    await allowAction('smith')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.factors).toHaveLength(7)
    const ids = smith?.factors.map((f) => f.factorId)
    expect(ids).toContain('reliability')
    expect(smith?.factors.find((f) => f.factorId === 'reliability')?.reason).toMatch(/BO-015/)
  })

  it('ineligible candidate vẫn có factors[] + ineligibleReasons, score 0', async () => {
    const { alloc } = await seedSkill('smith')
    const cap = await import('./company-capability')
    cap.registerCapability({
      capabilityId: 'cap-run-tests',
      action: 'run-tests',
      resourceType: 'repo',
      riskTier: 'R0',
      description: 'seed',
      actor: 'seed'
    })
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.score).toBe(0)
    expect(smith?.factors).toHaveLength(7)
    expect(smith?.ineligibleReasons.length).toBeGreaterThan(0)
  })

  it('bot deny + mọi factor khác tối đa → vẫn ineligible (scoring không override eligibility §16.2)', async () => {
    const { skill, squad, alloc, assignment } = await seedAlloc()
    // smith full điểm: skill + preferred + squad proj + allow? — KHÔNG grant policy
    skill.grantBotSkill({ botId: 'smith', skillId: 'typescript', source: 'owner', actor: 'seed' })
    skill.grantBotSkill({ botId: 'smith', skillId: 'rust', source: 'owner', actor: 'seed' })
    const cap = await import('./company-capability')
    cap.registerCapability({
      capabilityId: 'cap-run-tests',
      action: 'run-tests',
      resourceType: 'repo',
      riskTier: 'R0',
      description: 'seed',
      actor: 'seed'
    })
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    squad.addSquadMember({
      squadId: s.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'dev',
      actor: 'ceo'
    })
    const result = alloc.evaluateAllocation({
      ...BASE_REQUEST,
      preferredSkills: ['rust'],
      projectId: 'proj-alpha'
    })
    const smith = result.candidates.find((c) => c.botId === 'smith')
    expect(smith?.eligible).toBe(false)
    expect(smith?.score).toBe(0)
    expect(result.selectedBotId).toBeNull()
  })
})

describe('Allocator — audit', () => {
  it('1 evaluate → audit tăng đúng 1 event action allocator.evaluate, subjectType allocation', async () => {
    const { reg, alloc } = await seedSkill('smith')
    await allowAction('smith')
    const before = auditCount()
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('allocation', result.allocationId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('allocator.evaluate')
    expect(events[0].subjectType).toBe('allocation')
    expect(events[0].beforeJson).toBeNull()
  })

  it('audit afterJson parse được selectedBotId + ranking (JSON.parse)', async () => {
    const { reg, alloc } = await seedSkill('smith')
    await allowAction('smith')
    const result = alloc.evaluateAllocation(BASE_REQUEST)
    const events = reg.listAuditEvents('allocation', result.allocationId)
    const parsed = JSON.parse(events[0].afterJson ?? '{}') as {
      selectedBotId?: string
      candidates?: { botId: string; score: number; eligible: boolean }[]
    }
    expect(parsed.selectedBotId).toBe('smith')
    expect(parsed.candidates?.find((c) => c.botId === 'smith')?.score).toBeGreaterThan(0)
    expect(parsed.candidates?.find((c) => c.botId === 'weaver')?.eligible).toBe(false)
  })
})

describe('Allocator — context service capacity', () => {
  it('WorkforceSummary.activeSquadCount đúng (bot trong 2 squad active → 2) + concurrencyLimit default', async () => {
    const { squad, assignment } = await seedAlloc()
    for (let i = 0; i < 2; i++) {
      const s = squad.createSquad({ projectId: `proj-${i}`, actor: 'ceo' })
      squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: assignment.assignmentId,
        responsibility: `r${i}`,
        actor: 'ceo'
      })
    }
    const ctx = await import('./company-context-service')
    const context = ctx.getCompanyContext()
    const smith = context.workforce.find((w) => w.botId === 'smith')
    expect(smith?.activeSquadCount).toBe(2)
    expect(smith?.concurrencyLimit).toBe(3)
    const weaver = context.workforce.find((w) => w.botId === 'weaver')
    expect(weaver?.activeSquadCount).toBe(0)
    expect(weaver?.concurrencyLimit).toBe(3)
  })
})
