// BO-012 acceptance tests — Project/Squad Registry + membership (plan §6.1,
// §3.3, §7.3). createSquad/addSquadMember/removeSquadMember/closeSquad qua
// service company-squad.ts: membership bắt buộc position assignment hợp lệ
// (tồn tại + cùng bot + active), squad closed → roster đóng băng, bot nhiều
// squad không cap (§11 workload là BO-013), remove/close chỉ status flip +
// valid_to KHÔNG DELETE (history §22.1), audit ATOMIC 1 event/mutation, migration
// v21 mở/đóng DB mới — bảng + 3 index đủ, dữ liệu giữ nguyên.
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
// dọn bảng company_* trước mỗi test theo thứ tự FK (squad member → squad →
// assignment → membership → position → department → bot registry → audit).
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

/** Fixture: 2 bot + department + position + assignment cho bot chính. */
async function seedSquad() {
  const reg = await import('./company-bot-registry')
  const org = await import('./company-org-service')
  const pos = await import('./company-position-service')
  const squad = await import('./company-squad')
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
  return { reg, org, pos, squad, dept, position, assignment, assignmentWeaver }
}

describe('Squad — createSquad', () => {
  it('createSquad ok → status active, leadBotId null + audit squad.create subject squad', async () => {
    const { reg, squad } = await seedSquad()
    const before = auditCount()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    expect(s.status).toBe('active')
    expect(s.leadBotId).toBeNull()
    expect(s.projectId).toBe('proj-alpha')
    expect(s.createdAt).toBeGreaterThan(0)
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('squad', s.squadId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('squad.create')
    expect(events[0].subjectType).toBe('squad')
    expect(JSON.parse(events[0].afterJson ?? '{}').projectId).toBe('proj-alpha')
    expect(events[0].beforeJson).toBeNull()
  })

  it('createSquad + leadBotId hợp lệ → leadBotId set', async () => {
    const { squad } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-beta', leadBotId: 'smith', actor: 'ceo' })
    expect(s.leadBotId).toBe('smith')
    expect(squad.getSquad(s.squadId)).toEqual(s)
  })

  it('createSquad leadBotId không tồn tại → throw (getBot, không suy luận §16.2)', async () => {
    const { squad } = await seedSquad()
    expect(() =>
      squad.createSquad({ projectId: 'proj-x', leadBotId: 'ghost-bot', actor: 'ceo' })
    ).toThrow(/ghost-bot/)
  })

  it('createSquad projectId rỗng → throw', async () => {
    const { squad } = await seedSquad()
    expect(() => squad.createSquad({ projectId: '   ', actor: 'ceo' })).toThrow(/projectId/)
    expect(() => squad.createSquad({ projectId: 'p', actor: '' })).toThrow(/actor/)
  })
})

describe('Squad — addSquadMember', () => {
  it('addSquadMember ok → record + audit squad_member.add, audit tăng đúng 1 (atomic)', async () => {
    const { reg, squad, assignment } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    const before = auditCount()
    const m = squad.addSquadMember({
      squadId: s.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'frontend',
      actor: 'ceo'
    })
    expect(m.status).toBe('active')
    expect(m.validTo).toBeNull()
    expect(m.botId).toBe('smith')
    expect(m.assignmentId).toBe(assignment.assignmentId)
    expect(m.responsibility).toBe('frontend')
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('squad_membership', m.membershipId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('squad_member.add')
    expect(events[0].subjectType).toBe('squad_membership')
  })

  it('assignment thuộc bot khác → throw (fence §3.3 — cùng bot mới hợp lệ)', async () => {
    const { squad, assignmentWeaver } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    expect(() =>
      squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: assignmentWeaver.assignmentId,
        responsibility: 'r',
        actor: 'ceo'
      })
    ).toThrow(/không phải/)
  })

  it('assignment không tồn tại → throw', async () => {
    const { squad } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    expect(() =>
      squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: 'asg-missing',
        responsibility: 'r',
        actor: 'ceo'
      })
    ).toThrow(/asg-missing/)
  })

  it('assignment đã end (inactive) → throw (phải active §3.3)', async () => {
    const { pos, squad, assignment } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    pos.endPositionAssignment(assignment.assignmentId, 'ceo')
    expect(() =>
      squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: assignment.assignmentId,
        responsibility: 'r',
        actor: 'ceo'
      })
    ).toThrow(/hiệu lực/)
  })

  it('squad không tồn tại → throw', async () => {
    const { squad, assignment } = await seedSquad()
    expect(() =>
      squad.addSquadMember({
        squadId: 'squad-missing',
        botId: 'smith',
        assignmentId: assignment.assignmentId,
        responsibility: 'r',
        actor: 'ceo'
      })
    ).toThrow(/squad-missing/)
  })

  it('squad đã close → throw (roster đóng băng)', async () => {
    const { squad, assignment } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    squad.closeSquad(s.squadId, { actor: 'ceo' })
    expect(() =>
      squad.addSquadMember({
        squadId: s.squadId,
        botId: 'smith',
        assignmentId: assignment.assignmentId,
        responsibility: 'r',
        actor: 'ceo'
      })
    ).toThrow(/đã đóng/)
  })

  it('bot vào 2 squad khác nhau → OK, 2 record (§11 multi-squad không cap)', async () => {
    const { squad, assignment } = await seedSquad()
    const s1 = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    const s2 = squad.createSquad({ projectId: 'proj-beta', actor: 'ceo' })
    const m1 = squad.addSquadMember({
      squadId: s1.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'frontend',
      actor: 'ceo'
    })
    const m2 = squad.addSquadMember({
      squadId: s2.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'backend',
      actor: 'ceo'
    })
    expect(m1.membershipId).not.toBe(m2.membershipId)
    expect(squad.listBotSquads('smith')).toHaveLength(2)
    // cùng squad 2 lần cũng không cap (§11 — chỉ workload check BO-013)
    const m3 = squad.addSquadMember({
      squadId: s2.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'review',
      actor: 'ceo'
    })
    expect(squad.listSquadMembers(s2.squadId)).toHaveLength(2)
    expect(m3.status).toBe('active')
  })
})

describe('Squad — removeSquadMember không xoá', () => {
  it('remove → status inactive + validTo set, dòng CÒN; audit before/after; lần 2 no-op', async () => {
    const { reg, squad, assignment } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    const m = squad.addSquadMember({
      squadId: s.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'frontend',
      actor: 'ceo'
    })
    const removed = squad.removeSquadMember(m.membershipId, { actor: 'ceo' })
    expect(removed.status).toBe('inactive')
    expect(removed.validTo).toBeGreaterThan(0)
    expect(squad.getSquadMembership(m.membershipId)).toEqual(removed)
    expect(squad.listSquadMembers(s.squadId)).toHaveLength(1)

    const events = reg.listAuditEvents('squad_membership', m.membershipId)
    expect(events).toHaveLength(2)
    expect(events[0].action).toBe('squad_member.remove')
    expect(JSON.parse(events[0].beforeJson ?? '{}').status).toBe('active')
    expect(JSON.parse(events[0].afterJson ?? '{}').status).toBe('inactive')

    // đã inactive → no-op trả record, KHÔNG audit mới
    const before = auditCount()
    const again = squad.removeSquadMember(m.membershipId, { actor: 'ceo' })
    expect(again.status).toBe('inactive')
    expect(auditCount()).toBe(before)

    expect(() => squad.removeSquadMember('missing-membership', { actor: 'x' })).toThrow(
      /missing-membership/
    )
  })

  it('membershipId không tồn tại → throw (fence, không xoá gì §16.2)', async () => {
    const { squad } = await seedSquad()
    const ghost = 'mem-00000000-0000-4000-8000-000000000014'
    const before = auditCount()
    expect(() => squad.removeSquadMember(ghost, { actor: 'ceo' })).toThrow(/000000000014/)
    expect(auditCount()).toBe(before)
  })
})

describe('Squad — closeSquad', () => {
  it('close → status closed + audit; member giữ nguyên active (không tự remove)', async () => {
    const { reg, squad, assignment } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    const m = squad.addSquadMember({
      squadId: s.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'frontend',
      actor: 'ceo'
    })
    const closed = squad.closeSquad(s.squadId, { actor: 'ceo' })
    expect(closed.status).toBe('closed')
    expect(squad.getSquad(s.squadId)?.status).toBe('closed')
    // member giữ nguyên trạng thái riêng — close không tự remove (§22.1)
    expect(squad.getSquadMembership(m.membershipId)?.status).toBe('active')
    const events = reg.listAuditEvents('squad', s.squadId)
    expect(events).toHaveLength(2)
    expect(events[0].action).toBe('squad.close')
    expect(JSON.parse(events[0].beforeJson ?? '{}').status).toBe('active')
    expect(JSON.parse(events[0].afterJson ?? '{}').status).toBe('closed')

    expect(() => squad.closeSquad('missing-squad', { actor: 'x' })).toThrow(/missing-squad/)
  })

  it('close lần 2 → no-op: trả record, KHÔNG audit mới', async () => {
    const { squad } = await seedSquad()
    const s = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    squad.closeSquad(s.squadId, { actor: 'ceo' })
    const before = auditCount()
    const again = squad.closeSquad(s.squadId, { actor: 'ceo' })
    expect(again.status).toBe('closed')
    expect(auditCount()).toBe(before)
  })
})

describe('Squad — getters', () => {
  it('getSquad null khi thiếu; listSquads filter theo projectId; listSquadMembers; listBotSquads; getSquadMembership', async () => {
    const { squad, assignment, assignmentWeaver } = await seedSquad()
    expect(squad.getSquad('missing-squad')).toBeNull()
    expect(squad.getSquadMembership('missing-membership')).toBeNull()
    expect(squad.listSquads({})).toEqual([])

    const s1 = squad.createSquad({ projectId: 'proj-alpha', actor: 'ceo' })
    const s2 = squad.createSquad({ projectId: 'proj-beta', actor: 'ceo' })
    const m1 = squad.addSquadMember({
      squadId: s1.squadId,
      botId: 'smith',
      assignmentId: assignment.assignmentId,
      responsibility: 'frontend',
      actor: 'ceo'
    })
    const m2 = squad.addSquadMember({
      squadId: s1.squadId,
      botId: 'weaver',
      assignmentId: assignmentWeaver.assignmentId,
      responsibility: 'backend',
      actor: 'ceo'
    })

    expect(squad.listSquads({ projectId: 'proj-alpha' }).map((x) => x.squadId)).toEqual([
      s1.squadId
    ])
    expect(
      squad
        .listSquads({})
        .map((x) => x.squadId)
        .sort()
    ).toEqual([s1.squadId, s2.squadId].sort())
    expect(
      squad
        .listSquadMembers(s1.squadId)
        .map((x) => x.membershipId)
        .sort()
    ).toEqual([m1.membershipId, m2.membershipId].sort())
    expect(squad.listSquadMembers(s2.squadId)).toEqual([])
    expect(squad.listBotSquads('smith').map((x) => x.membershipId)).toEqual([m1.membershipId])
    expect(squad.listBotSquads('ghost')).toEqual([])
    expect(squad.getSquadMembership(m1.membershipId)).toEqual(m1)
  })
})

describe('Migration v21 — company_squads + company_squad_members', () => {
  it('mở DB mới: đủ bảng + 3 index; đóng mở lại: dữ liệu giữ nguyên, version 21', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo012-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name IN ('company_squads','company_squad_members'))
                OR (type='index' AND name IN (
                  'idx_company_squads_project',
                  'idx_company_squad_members_bot',
                  'idx_company_squad_members_squad'))
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual([
        'company_squad_members',
        'company_squads',
        'idx_company_squad_members_bot',
        'idx_company_squad_members_squad',
        'idx_company_squads_project'
      ])

      // FK parents trước (bot → dept → position → assignment), rồi squad + member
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
          `INSERT INTO company_position_assignments
             (assignment_id, bot_id, position_id, department_id, assignment_type, status, valid_from, valid_to, created_at, updated_at)
           VALUES ('asg-mig', 'bot-mig', 'pos-mig', 'dept-mig', 'primary', 'active', 1, NULL, 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_squads
             (squad_id, project_id, lead_bot_id, status, created_at, updated_at)
           VALUES ('squad-mig', 'proj-mig', 'bot-mig', 'active', 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_squad_members
             (membership_id, squad_id, bot_id, assignment_id, responsibility, status, valid_from, valid_to, created_at, updated_at)
           VALUES ('mem-mig', 'squad-mig', 'bot-mig', 'asg-mig', 'dev', 'active', 1, NULL, 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2.prepare('SELECT squad_id FROM company_squads WHERE squad_id = ?').get('squad-mig')
      ).toEqual({
        squad_id: 'squad-mig'
      })
      expect(
        db2
          .prepare('SELECT membership_id FROM company_squad_members WHERE membership_id = ?')
          .get('mem-mig')
      ).toEqual({ membership_id: 'mem-mig' })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 21').get()).toEqual(
        {
          version: 21
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
