// BO-006 acceptance tests — Membership + Position Assignment (plan §7.3).
// addMembership/endMembership + assignPosition/endPositionAssignment:
// CRUD round-trip, bot/department/position phải tồn tại (adapter BO-004 +
// BO-005, không suy luận), mismatch department chặn, tối đa 1 membership
// primary active per bot (secondary thoải mái, assignment không cap), audit
// ATOMIC 1 event/mutation, end giữ dòng (inactive + valid_to), migration v16
// mở/đóng DB mới — bảng + index đủ, dữ liệu giữ nguyên.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác (không nằm FRESH_DB_PER_TEST_FILES) — tự
// dọn bảng company_* trước mỗi test theo thứ tự FK (assignment → membership →
// position → department → bot registry → audit).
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

/** Fixture: 1 bot + 2 department + 1 position thuộc dept chính. */
async function seedOrg() {
  const reg = await import('./company-bot-registry')
  const org = await import('./company-org-service')
  const pos = await import('./company-position-service')
  reg.registerBot({ botId: 'smith', source: 'native', actor: 'seed' })
  const deptA = org.createDepartment({
    code: 'engineering',
    name: 'Engineering',
    description: 'd',
    actor: 'ceo'
  })
  const deptB = org.createDepartment({
    code: 'research',
    name: 'Research',
    description: 'd',
    actor: 'ceo'
  })
  const position = pos.createPosition({
    departmentId: deptA.departmentId,
    title: 'Senior Engineer',
    level: 'lead',
    actor: 'ceo'
  })
  return { reg, org, pos, deptA, deptB, position }
}

describe('Membership — addMembership qua service', () => {
  it('addMembership → getMembership round-trip đủ trường; listBotMemberships', async () => {
    const { org, deptA } = await seedOrg()
    const m = org.addMembership({
      botId: 'smith',
      departmentId: deptA.departmentId,
      membershipType: 'primary',
      actor: 'ceo'
    })
    expect(m.status).toBe('active')
    expect(m.membershipType).toBe('primary')
    expect(m.validTo).toBeNull()
    expect(m.validFrom).toBeGreaterThan(0)
    expect(org.getMembership(m.membershipId)).toEqual(m)
    expect(org.getMembership('missing-membership')).toBeNull()
    expect(org.listBotMemberships('smith').map((x) => x.membershipId)).toEqual([m.membershipId])
    expect(org.listBotMemberships('ghost')).toEqual([])
  })

  it('bot không tồn tại → throw (adapter BO-004); department không tồn tại → throw; membershipType sai → throw', async () => {
    const { org, deptA } = await seedOrg()
    expect(() =>
      org.addMembership({
        botId: 'ghost-bot',
        departmentId: deptA.departmentId,
        membershipType: 'primary',
        actor: 'x'
      })
    ).toThrow(/ghost-bot/)
    expect(() =>
      org.addMembership({
        botId: 'smith',
        departmentId: 'dept-missing',
        membershipType: 'primary',
        actor: 'x'
      })
    ).toThrow(/dept-missing/)
    expect(() =>
      org.addMembership({
        botId: 'smith',
        departmentId: deptA.departmentId,
        membershipType: 'tertiary' as never,
        actor: 'x'
      })
    ).toThrow(/membershipType/)
  })

  it('tối đa 1 membership primary active per bot — thứ 2 chặn trong transaction; secondary thoải mái; end xong thêm primary mới được', async () => {
    const { org, deptA, deptB } = await seedOrg()
    const primary = org.addMembership({
      botId: 'smith',
      departmentId: deptA.departmentId,
      membershipType: 'primary',
      actor: 'ceo'
    })
    // secondary nhiều bộ phận không giới hạn
    const sec1 = org.addMembership({
      botId: 'smith',
      departmentId: deptB.departmentId,
      membershipType: 'secondary',
      actor: 'ceo'
    })
    const sec2 = org.addMembership({
      botId: 'smith',
      departmentId: deptA.departmentId,
      membershipType: 'secondary',
      actor: 'ceo'
    })
    expect(() =>
      org.addMembership({
        botId: 'smith',
        departmentId: deptB.departmentId,
        membershipType: 'primary',
        actor: 'ceo'
      })
    ).toThrow(/primary/)
    // conflict KHÔNG ghi audit (list ORDER BY valid_from,id — cùng ms nên so
    // dạng set, UUID tiebreak không đoán được thứ tự)
    expect(
      org
        .listBotMemberships('smith')
        .map((x) => x.membershipId)
        .sort()
    ).toEqual([primary.membershipId, sec1.membershipId, sec2.membershipId].sort())
    // end primary cũ → thêm primary mới OK (home department đơn xét active)
    org.endMembership(primary.membershipId, 'ceo')
    const newPrimary = org.addMembership({
      botId: 'smith',
      departmentId: deptB.departmentId,
      membershipType: 'primary',
      actor: 'ceo'
    })
    expect(newPrimary.status).toBe('active')
    expect(org.listBotMemberships('smith')).toHaveLength(4)
  })

  it('bot khác có primary riêng — không chặn bot khác (cap per bot)', async () => {
    const reg = await import('./company-bot-registry')
    const { org, deptA } = await seedOrg()
    reg.registerBot({ botId: 'weaver', source: 'native', actor: 'seed' })
    org.addMembership({
      botId: 'smith',
      departmentId: deptA.departmentId,
      membershipType: 'primary',
      actor: 'x'
    })
    const other = org.addMembership({
      botId: 'weaver',
      departmentId: deptA.departmentId,
      membershipType: 'primary',
      actor: 'x'
    })
    expect(other.status).toBe('active')
  })
})

describe('Membership — endMembership không xoá', () => {
  it('end → status inactive + valid_to set, dòng CÒN; audit membership.end before/after; end lần 2 no-op không audit', async () => {
    const { org, reg, deptA } = await seedOrg()
    const m = org.addMembership({
      botId: 'smith',
      departmentId: deptA.departmentId,
      membershipType: 'primary',
      actor: 'ceo'
    })
    const ended = org.endMembership(m.membershipId, 'ceo')
    expect(ended.status).toBe('inactive')
    expect(ended.validTo).toBeGreaterThan(0)
    // dòng không xoá — history giữ nguyên
    expect(org.getMembership(m.membershipId)).toEqual(ended)
    expect(org.listBotMemberships('smith')).toHaveLength(1)

    const events = reg.listAuditEvents('membership', m.membershipId)
    expect(events).toHaveLength(2)
    expect(events[0].action).toBe('membership.end') // newest trước
    expect(JSON.parse(events[0].beforeJson ?? '{}').status).toBe('active')
    expect(JSON.parse(events[0].afterJson ?? '{}').status).toBe('inactive')
    expect(events[1].action).toBe('membership.create')

    // đã inactive → no-op trả record, KHÔNG thêm audit
    const again = org.endMembership(m.membershipId, 'ceo')
    expect(again.status).toBe('inactive')
    expect(reg.listAuditEvents('membership', m.membershipId)).toHaveLength(2)

    expect(() => org.endMembership('missing-membership', 'x')).toThrow(/missing-membership/)
  })
})

describe('Position Assignment — assignPosition qua service', () => {
  it('assignPosition → getPositionAssignment round-trip; nhiều assignment active không cap; listBotPositions', async () => {
    const { reg, pos, deptA, deptB, position } = await seedOrg()
    const posB = pos.createPosition({
      departmentId: deptB.departmentId,
      title: 'Researcher',
      level: 'specialist',
      actor: 'ceo'
    })
    const a1 = pos.assignPosition({
      botId: 'smith',
      positionId: position.positionId,
      departmentId: deptA.departmentId,
      assignmentType: 'primary',
      actor: 'ceo'
    })
    const a2 = pos.assignPosition({
      botId: 'smith',
      positionId: posB.positionId,
      departmentId: deptB.departmentId,
      assignmentType: 'secondary',
      actor: 'ceo'
    })
    expect(a1.status).toBe('active')
    expect(a1.validTo).toBeNull()
    expect(pos.getPositionAssignment(a1.assignmentId)).toEqual(a1)
    expect(pos.getPositionAssignment('missing-assignment')).toBeNull()
    // assignment KHÔNG có cap primary như membership (plan §3.3 chỉ cap membership)
    const a3 = pos.assignPosition({
      botId: 'smith',
      positionId: posB.positionId,
      departmentId: deptB.departmentId,
      assignmentType: 'primary',
      actor: 'ceo'
    })
    // list ORDER BY valid_from,id — cùng ms nên so dạng set
    expect(
      pos
        .listBotPositions('smith')
        .map((x) => x.assignmentId)
        .sort()
    ).toEqual([a1.assignmentId, a2.assignmentId, a3.assignmentId].sort())
    expect(pos.listBotPositions('ghost')).toEqual([])
    const assigns = reg.listAuditEvents('position_assignment', a1.assignmentId)
    expect(assigns).toHaveLength(1)
    expect(assigns[0].action).toBe('position.assign')
    expect(assigns[0].subjectType).toBe('position_assignment')
  })

  it('bot/position/department không tồn tại → throw; departmentId không khớp position.departmentId → throw', async () => {
    const { pos, deptA, deptB, position } = await seedOrg()
    expect(() =>
      pos.assignPosition({
        botId: 'ghost-bot',
        positionId: position.positionId,
        departmentId: deptA.departmentId,
        assignmentType: 'primary',
        actor: 'x'
      })
    ).toThrow(/ghost-bot/)
    expect(() =>
      pos.assignPosition({
        botId: 'smith',
        positionId: 'pos-missing',
        departmentId: deptA.departmentId,
        assignmentType: 'primary',
        actor: 'x'
      })
    ).toThrow(/pos-missing/)
    expect(() =>
      pos.assignPosition({
        botId: 'smith',
        positionId: position.positionId,
        departmentId: 'dept-missing',
        assignmentType: 'primary',
        actor: 'x'
      })
    ).toThrow(/dept-missing/)
    // position thuộc deptA — gán qua deptB mismatch → throw, không ghi row
    expect(() =>
      pos.assignPosition({
        botId: 'smith',
        positionId: position.positionId,
        departmentId: deptB.departmentId,
        assignmentType: 'primary',
        actor: 'x'
      })
    ).toThrow(/khớp/)
    expect(() =>
      pos.assignPosition({
        botId: 'smith',
        positionId: position.positionId,
        departmentId: deptA.departmentId,
        assignmentType: 'quaternary' as never,
        actor: 'x'
      })
    ).toThrow(/assignmentType/)
  })

  it('endPositionAssignment → inactive + valid_to set, dòng CÒN; audit position.end before/after; lần 2 no-op', async () => {
    const { reg, pos, deptA, position } = await seedOrg()
    const a = pos.assignPosition({
      botId: 'smith',
      positionId: position.positionId,
      departmentId: deptA.departmentId,
      assignmentType: 'primary',
      actor: 'ceo'
    })
    const ended = pos.endPositionAssignment(a.assignmentId, 'ceo')
    expect(ended.status).toBe('inactive')
    expect(ended.validTo).toBeGreaterThan(0)
    expect(pos.getPositionAssignment(a.assignmentId)).toEqual(ended)
    expect(pos.listBotPositions('smith')).toHaveLength(1)

    const events = reg.listAuditEvents('position_assignment', a.assignmentId)
    expect(events).toHaveLength(2)
    expect(events[0].action).toBe('position.end')
    expect(JSON.parse(events[0].beforeJson ?? '{}').status).toBe('active')
    expect(JSON.parse(events[0].afterJson ?? '{}').status).toBe('inactive')

    const again = pos.endPositionAssignment(a.assignmentId, 'ceo')
    expect(again.status).toBe('inactive')
    expect(reg.listAuditEvents('position_assignment', a.assignmentId)).toHaveLength(2)

    expect(() => pos.endPositionAssignment('missing-assignment', 'x')).toThrow(/missing-assignment/)
  })
})

describe('Migration v16 — company_memberships + company_position_assignments', () => {
  it('mở DB mới: đủ bảng + index; đóng mở lại: idempotent, dữ liệu giữ nguyên', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo006-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name IN ('company_memberships','company_position_assignments'))
                OR (type='index' AND name IN (
                  'idx_company_memberships_bot','idx_company_memberships_dept',
                  'idx_company_position_assignments_bot','idx_company_position_assignments_position'))
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual([
        'company_memberships',
        'company_position_assignments',
        'idx_company_memberships_bot',
        'idx_company_memberships_dept',
        'idx_company_position_assignments_bot',
        'idx_company_position_assignments_position'
      ])

      // FK parents trước (bot → department → position), rồi 2 row đại diện
      db1
        .prepare(
          `INSERT INTO company_bot_registry (bot_id, identity_ref, source, status, created_at, updated_at)
           VALUES ('bot-mig', 'identity-mig', 'native', 'active', 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_departments
             (department_id, code, name, description, head_bot_id, parent_department_id, status, created_at, updated_at)
           VALUES ('dept-mig', 'mig-dept', 'Migration Dept', NULL, NULL, NULL, 'active', 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_positions
             (position_id, department_id, title, level, charter_ref, created_at, updated_at)
           VALUES ('pos-mig', 'dept-mig', 'Migration Pos', 'lead', NULL, 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_memberships
             (membership_id, bot_id, department_id, membership_type, status, valid_from, valid_to, created_at, updated_at)
           VALUES ('mem-mig', 'bot-mig', 'dept-mig', 'primary', 'active', 1, NULL, 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_position_assignments
             (assignment_id, bot_id, position_id, department_id, assignment_type, status, valid_from, valid_to, created_at, updated_at)
           VALUES ('asg-mig', 'bot-mig', 'pos-mig', 'dept-mig', 'primary', 'active', 1, NULL, 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2
          .prepare('SELECT membership_id FROM company_memberships WHERE membership_id = ?')
          .get('mem-mig')
      ).toEqual({ membership_id: 'mem-mig' })
      expect(
        db2
          .prepare('SELECT assignment_id FROM company_position_assignments WHERE assignment_id = ?')
          .get('asg-mig')
      ).toEqual({ assignment_id: 'asg-mig' })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 16').get()).toEqual(
        {
          version: 16
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
