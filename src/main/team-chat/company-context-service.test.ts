// BO-009 acceptance tests — CompanyContextService read-only (plan §15.3).
// Seed QUA service BO-004/005/006 (registerBot/createDepartment/createPosition/
// addMembership/assignPosition/setBotStatus) — không INSERT trừ 1 case invariant
// gãy (2 primary active chỉ tạo được bằng write ngoài service). Proof đọc sạch:
// bytes team-chat.db (+ -wal) bất biến qua 4 lượt đọc.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác (không nằm FRESH_DB_PER_TEST_FILES) — tự
// dọn bảng company_* trước mỗi test theo thứ tự FK (mirror
// company-membership-assignment.test.ts).
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_position_assignments').run()
    db.prepare('DELETE FROM company_memberships').run()
    db.prepare('DELETE FROM company_positions').run()
    db.prepare('DELETE FROM company_departments').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

/** Fixture: smith (primary engineering + Senior Engineer) + weaver (secondary
 *  engineering). Trả services + ids để test tự ghép thêm. */
async function seedOrg() {
  const reg = await import('./company-bot-registry')
  const org = await import('./company-org-service')
  const pos = await import('./company-position-service')
  const ctx = await import('./company-context-service')
  reg.registerBot({ botId: 'smith', source: 'native', actor: 'seed' })
  reg.registerBot({ botId: 'weaver', source: 'native', actor: 'seed' })
  const deptA = org.createDepartment({
    code: 'engineering',
    name: 'Engineering',
    description: 'Build',
    actor: 'seed'
  })
  const deptB = org.createDepartment({
    code: 'research',
    name: 'Research',
    description: 'Explore',
    actor: 'seed'
  })
  const position = pos.createPosition({
    departmentId: deptA.departmentId,
    title: 'Senior Engineer',
    level: 'lead',
    actor: 'seed'
  })
  org.addMembership({
    botId: 'smith',
    departmentId: deptA.departmentId,
    membershipType: 'primary',
    actor: 'seed'
  })
  org.addMembership({
    botId: 'weaver',
    departmentId: deptA.departmentId,
    membershipType: 'secondary',
    actor: 'seed'
  })
  pos.assignPosition({
    botId: 'smith',
    positionId: position.positionId,
    departmentId: deptA.departmentId,
    assignmentType: 'primary',
    actor: 'seed'
  })
  return { ctx, reg, org, pos, deptA, deptB, position }
}

describe('CompanyContext — read-only aggregation (BO-009)', () => {
  it('DB rỗng → context rỗng + digest zero, không throw', async () => {
    const ctx = await import('./company-context-service')
    const context = ctx.getCompanyContext()
    expect(context.departments).toEqual([])
    expect(context.positions).toEqual([])
    expect(context.workforce).toEqual([])
    expect(typeof context.generatedAt).toBe('number')

    expect(ctx.getCompanyDigest()).toEqual({
      botCount: 0,
      activeBotCount: 0,
      departmentCount: 0,
      filledHeadCount: 0,
      membershipActiveCount: 0,
      assignmentActiveCount: 0,
      generatedAt: expect.any(Number)
    })
  })

  it('seed qua services → departments/positions/workforce aggregation đúng', async () => {
    const { ctx, deptA, deptB, position } = await seedOrg()
    const context = ctx.getCompanyContext()

    expect(context.departments).toHaveLength(2)
    const eng = context.departments.find((d) => d.departmentId === deptA.departmentId)
    expect(eng).toMatchObject({
      name: 'Engineering',
      mission: 'Build',
      headBotId: null,
      headName: null,
      activeMemberCount: 2 // smith primary + weaver secondary, cùng active
    })
    expect(
      context.departments.find((d) => d.departmentId === deptB.departmentId)?.activeMemberCount
    ).toBe(0)

    expect(context.positions).toHaveLength(1)
    expect(context.positions[0]).toMatchObject({
      positionId: position.positionId,
      title: 'Senior Engineer',
      departmentId: deptA.departmentId,
      level: 'lead',
      activeAssignmentCount: 1
    })

    expect(context.workforce).toHaveLength(2) // bot không membership vẫn nằm trong workforce
    const smith = context.workforce.find((w) => w.botId === 'smith')
    expect(smith).toMatchObject({
      name: 'smith',
      status: 'active',
      homeDepartmentId: deptA.departmentId,
      homeDepartmentName: 'Engineering',
      activePositionTitles: ['Senior Engineer']
    })
    // secondary không đếm làm home (plan §3.3 — home department đơn)
    expect(context.workforce.find((w) => w.botId === 'weaver')).toMatchObject({
      status: 'active',
      homeDepartmentId: null,
      homeDepartmentName: null,
      activePositionTitles: []
    })
  })

  it('membership inactive bị loại — home về null, activeMemberCount giảm, assignment vẫn còn', async () => {
    const { ctx, org, deptA } = await seedOrg()
    const primary = org
      .listBotMemberships('smith')
      .find((m) => m.membershipType === 'primary' && m.status === 'active')
    org.endMembership(primary!.membershipId, 'seed')

    const context = ctx.getCompanyContext()
    const smith = context.workforce.find((w) => w.botId === 'smith')
    expect(smith?.homeDepartmentId).toBeNull()
    expect(smith?.homeDepartmentName).toBeNull()
    expect(smith?.activePositionTitles).toEqual(['Senior Engineer']) // assignment independent
    expect(
      context.departments.find((d) => d.departmentId === deptA.departmentId)?.activeMemberCount
    ).toBe(1)
  })

  it('resolveBotHomeDepartment: primary đúng; secondary-only/bot lạ → null; 2 primary → throw fail-loud', async () => {
    const { ctx, deptA, deptB } = await seedOrg()
    expect(ctx.resolveBotHomeDepartment('smith')).toBe(deptA.departmentId)
    expect(ctx.resolveBotHomeDepartment('weaver')).toBeNull() // secondary không đếm
    expect(ctx.resolveBotHomeDepartment('ghost')).toBeNull() // bot không tồn tại

    // invariant gãy chỉ tạo được bằng write NGOÀI service — raw INSERT primary thứ 2
    withTeamDbVal((db) => {
      db.prepare(
        `INSERT INTO company_memberships
           (membership_id, bot_id, department_id, membership_type, status, valid_from, valid_to, created_at, updated_at)
         VALUES ('m-broken', 'smith', ?, 'primary', 'active', 1, NULL, 1, 1)`
      ).run(deptB.departmentId)
      return true
    }, false)
    expect(() => ctx.resolveBotHomeDepartment('smith')).toThrow(/2 membership primary active/)
  })

  it('listDepartmentMembers gồm cả secondary; department không có thành viên → rỗng', async () => {
    const { ctx, deptA, deptB } = await seedOrg()
    const members = ctx.listDepartmentMembers(deptA.departmentId)
    expect(members).toHaveLength(2)
    // thứ tự theo valid_from + membership_id (uuid) — assert theo find, không theo index
    expect(members.find((m) => m.botId === 'smith')).toMatchObject({
      name: 'smith',
      membershipType: 'primary',
      status: 'active',
      validFrom: expect.any(Number)
    })
    expect(members.find((m) => m.botId === 'weaver')).toMatchObject({
      membershipType: 'secondary',
      status: 'active'
    })
    expect(ctx.listDepartmentMembers(deptB.departmentId)).toEqual([])
  })

  it('digest đếm khớp: bot retired làm activeBotCount ≠ botCount; filledHead theo head_bot_id', async () => {
    const { ctx, reg, org, deptA, position } = await seedOrg()
    org.assignDepartmentHead(deptA.departmentId, 'smith', 'seed')
    reg.setBotStatus('weaver', 'retired', 'seed') // membership weaver vẫn active

    expect(ctx.getCompanyDigest()).toEqual({
      botCount: 2, // đếm TẤT CẢ dòng, kể cả retired
      activeBotCount: 1, // chỉ status='active'
      departmentCount: 2,
      filledHeadCount: 1, // deptA có head, deptB không
      membershipActiveCount: 2,
      assignmentActiveCount: 1, // smith → Senior Engineer
      generatedAt: expect.any(Number)
    })
    // position phủ head assignment không đổi activeAssignmentCount (head ≠ assignment)
    expect(position.positionId).toBeDefined()
  })

  it('đọc sạch — bytes team-chat.db (+ -wal) bất biến trước/sau 4 lượt đọc', async () => {
    const { ctx, deptA } = await seedOrg()
    const dbPath = join(process.env.ORCA_APP_DATA as string, 'team-chat', 'team-chat.db')
    const snapshot = (): string =>
      [dbPath, `${dbPath}-wal`]
        .map((file) => {
          try {
            return readFileSync(file).toString('base64')
          } catch {
            return 'absent'
          }
        })
        .join('|')

    const before = snapshot()
    ctx.getCompanyContext()
    ctx.getCompanyDigest()
    ctx.resolveBotHomeDepartment('smith')
    ctx.listDepartmentMembers(deptA.departmentId)
    expect(snapshot()).toBe(before)
  })
})
