// BO-007 acceptance tests — migrateRosterToRegistry + listMembersCompat (plan
// §7.4/§14.1/§14.5). 7 groups: (1) dry-run no-write; (2) explicit mapping
// correct; (3) unresolved KHÔNG auto-active; (4) idempotent run 2 no-op; (5)
// dual-read merge by botId; (6) original roster KV intact; (7) invalidJson +
// duplicateNames report.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { BotController } from '../bots/bot-controller'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB dùng chung — dọn bảng company_* + kv roster trước mỗi test (FK order).
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_position_assignments').run()
    db.prepare('DELETE FROM company_memberships').run()
    db.prepare('DELETE FROM company_positions').run()
    db.prepare('DELETE FROM company_departments').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM kv WHERE key LIKE ' + "'company.roster.member.%'").run()
    return true
  }, false)
})

// Helper seed roster members qua upsert (chặn tên trùng — dup-name test row
// phải đi seedRawKv raw INSERT).
async function seedRoster(
  members: {
    id: string
    name: string
    role: string
    skillIds: string[]
    groupId: string | null
  }[]
) {
  const { upsertRosterMember } = await import('./company-roster')
  for (const m of members) {
    upsertRosterMember(m)
  }
}

// Raw kv INSERT — dùng cho row JSON hỏng hoặc tên trùng (upsertRosterMember
// throw tên trùng nên không dùng được).
function seedRawKv(id: string, value: string) {
  const db = withTeamDbVal((db) => db, null)
  db.prepare('INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
    `company.roster.member.${id}`,
    value,
    Date.now()
  )
}

// Fake bots dep cho registerBot native: chỉ bots khớp member.id đang migrate.
// Cast qua unknown — test không cần full BotController shape (43 field).
type BotsDep = Pick<BotController, 'enabled' | 'list'>
function fakeBotsDep(ids: string[]): BotsDep {
  return {
    enabled: () => true,
    list: () => ids.map((id) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }))
  } as unknown as BotsDep
}

describe('BO-007 migrateRosterToRegistry', () => {
  it('dry-run KHÔNG ghi DB — counters đếm "sẽ tạo", skippedExisting=0', async () => {
    const { migrateRosterToRegistry } = await import('./company-roster-migration')
    await seedRoster([
      { id: 'roster-import-smith', name: 'smith', role: 'worker', skillIds: [], groupId: 'eng' }
    ])

    const report = migrateRosterToRegistry({
      dryRun: true,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith'])
    })

    expect(report.dryRun).toBe(true)
    expect(report.mapped).toBe(1)
    expect(report.departmentsCreated).toBe(1)
    expect(report.positionsCreated).toBe(1)
    expect(report.membershipsCreated).toBe(1)
    expect(report.assignmentsCreated).toBe(1)
    expect(report.skippedExisting).toBe(0)

    // verify nothing written
    const { listDepartments, listBotMemberships } = await import('./company-org-service')
    const { listPositionsByDepartment, listBotPositions } =
      await import('./company-position-service')
    const { getBot } = await import('./company-bot-registry')
    expect(listDepartments().length).toBe(0)
    expect(listPositionsByDepartment('').length).toBe(0)
    expect(getBot('smith')).toBeNull()
    expect(listBotMemberships('smith').length).toBe(0)
    expect(listBotPositions('smith').length).toBe(0)
  })

  it('mapping explicit đúng: department/position/membership/assignment tạo đủ', async () => {
    const { migrateRosterToRegistry } = await import('./company-roster-migration')
    await seedRoster([
      { id: 'roster-import-smith', name: 'smith', role: 'engineer', skillIds: [], groupId: 'eng' },
      { id: 'roster-import-jones', name: 'jones', role: 'qa', skillIds: [], groupId: 'eng' }
    ])

    const report = migrateRosterToRegistry({
      dryRun: false,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        engineer: { departmentCode: 'engineering', title: 'Engineer', level: 'lead' },
        qa: { departmentCode: 'engineering', title: 'QA Engineer', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith', 'jones']),
      actor: 'ceo'
    })

    expect(report.mapped).toBe(2)
    expect(report.departmentsCreated).toBe(1)
    expect(report.positionsCreated).toBe(2)
    expect(report.membershipsCreated).toBe(2)
    expect(report.assignmentsCreated).toBe(2)

    const { listDepartments, listBotMemberships } = await import('./company-org-service')
    const { listPositionsByDepartment, listBotPositions } =
      await import('./company-position-service')
    const dept = listDepartments().find((d) => d.code === 'engineering')
    expect(dept).toBeDefined()
    expect(listPositionsByDepartment(dept!.departmentId).length).toBe(2)
    for (const botId of ['smith', 'jones']) {
      expect(listBotMemberships(botId).length).toBe(1)
      expect(listBotPositions(botId).length).toBe(1)
    }
  })

  it('unresolved identity/group/role KHÔNG auto-active — vào review queue unresolved', async () => {
    const { migrateRosterToRegistry } = await import('./company-roster-migration')
    await seedRoster([
      { id: 'not-import-x', name: 'x', role: 'worker', skillIds: [], groupId: 'eng' }, // no import regex
      {
        id: 'roster-import-unknown',
        name: 'unknown',
        role: 'worker',
        skillIds: [],
        groupId: 'eng'
      }, // bot not in registry/Bots
      { id: 'roster-import-smith', name: 'smith', role: 'worker', skillIds: [], groupId: 'nopmap' }, // group unmapped
      { id: 'roster-import-jones', name: 'jones', role: 'norolemap', skillIds: [], groupId: 'eng' } // role unmapped
    ])

    const report = migrateRosterToRegistry({
      dryRun: false,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith', 'jones']) // jones resolve được identity để chạm role-unmapped
    })

    expect(report.unresolved.length).toBe(4)
    const kinds = report.unresolved.map((u) => u.kind)
    expect(kinds.filter((k) => k === 'identity').length).toBe(2)
    expect(kinds.filter((k) => k === 'group').length).toBe(1)
    expect(kinds.filter((k) => k === 'role').length).toBe(1)

    // jones active đến bước role: dept + membership đã tạo, KHÔNG position.
    // smith group unmapped: KHÔNG membership.
    const { listDepartments, listBotMemberships } = await import('./company-org-service')
    const { listBotPositions } = await import('./company-position-service')
    const { getBot } = await import('./company-bot-registry')
    expect(listDepartments().length).toBe(1) // engineering tạo qua jones (group eng mapped)
    expect(getBot('jones')).not.toBeNull() // registerBot native đã chạy
    expect(getBot('unknown')).toBeNull()
    expect(listBotMemberships('smith').length).toBe(0)
    expect(listBotMemberships('jones').length).toBe(1)
    expect(listBotPositions('jones').length).toBe(0)
  })

  it('idempotent: run 2 no-op — skippedExisting đếm membership/assignment đã có', async () => {
    const { migrateRosterToRegistry } = await import('./company-roster-migration')
    await seedRoster([
      { id: 'roster-import-smith', name: 'smith', role: 'worker', skillIds: [], groupId: 'eng' }
    ])

    const r1 = migrateRosterToRegistry({
      dryRun: false,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith'])
    })
    expect(r1.membershipsCreated).toBe(1)
    expect(r1.assignmentsCreated).toBe(1)
    expect(r1.skippedExisting).toBe(0)

    const r2 = migrateRosterToRegistry({
      dryRun: false,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith'])
    })
    expect(r2.membershipsCreated).toBe(0)
    expect(r2.assignmentsCreated).toBe(0)
    expect(r2.skippedExisting).toBe(2) // membership + assignment
    expect(r2.departmentsCreated).toBe(0)
    expect(r2.positionsCreated).toBe(0)

    // verify no duplicates
    const { listBotMemberships } = await import('./company-org-service')
    const { listBotPositions } = await import('./company-position-service')
    expect(listBotMemberships('smith').length).toBe(1)
    expect(listBotPositions('smith').length).toBe(1)
  })

  it('listMembersCompat: merge roster + registry theo botId, registry-only KHÔNG tổng hợp', async () => {
    const { migrateRosterToRegistry, listMembersCompat } =
      await import('./company-roster-migration')
    await seedRoster([
      { id: 'roster-import-smith', name: 'smith', role: 'worker', skillIds: [], groupId: 'eng' },
      { id: 'roster-import-jones', name: 'jones', role: 'qa', skillIds: [], groupId: 'eng' },
      { id: 'roster-import-no-bot', name: 'nobot', role: 'worker', skillIds: [], groupId: null }
    ])

    migrateRosterToRegistry({
      dryRun: false,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' },
        qa: { departmentCode: 'engineering', title: 'QA Engineer', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith', 'jones'])
    })

    const compat = listMembersCompat()
    expect(compat.length).toBe(3)

    const { listDepartments } = await import('./company-org-service')
    const dept = listDepartments().find((d) => d.code === 'engineering')!

    const smith = compat.find((c) => c.name === 'smith')!
    expect(smith.botId).toBe('smith')
    expect(smith.registryStatus).toBe('active')
    // departmentIds là registry UUID (listBotMemberships), không phải code
    expect(smith.departmentIds).toEqual(expect.arrayContaining([dept.departmentId]))

    const jones = compat.find((c) => c.name === 'jones')!
    expect(jones.botId).toBe('jones')
    expect(jones.registryStatus).toBe('active')

    const nobot = compat.find((c) => c.name === 'nobot')!
    expect(nobot.botId).toBeNull()
    expect(nobot.registryStatus).toBeNull()
    expect(nobot.departmentIds).toEqual([])
  })

  it('original roster KV intact sau migration — không xoá, không sửa record gốc', async () => {
    const { migrateRosterToRegistry } = await import('./company-roster-migration')
    await seedRoster([
      {
        id: 'roster-import-smith',
        name: 'smith',
        role: 'worker',
        skillIds: ['skill-a'],
        groupId: 'eng'
      }
    ])

    const { getRosterMember } = await import('./company-roster')
    const before = getRosterMember('roster-import-smith')
    expect(before?.skillIds).toEqual(['skill-a'])
    expect(before?.groupId).toBe('eng')

    migrateRosterToRegistry({
      dryRun: false,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' }
      },
      bots: fakeBotsDep(['smith'])
    })

    const after = getRosterMember('roster-import-smith')
    expect(after).toEqual(before) // identical
  })

  it('invalidJson + duplicateNames báo cáo đúng — listRosterMembers bỏ qua im', async () => {
    const { migrateRosterToRegistry } = await import('./company-roster-migration')
    await seedRoster([
      { id: 'roster-import-a', name: 'alpha', role: 'worker', skillIds: [], groupId: 'eng' }
    ])
    // 'Alpha' trùng lower-case 'alpha' — upsertRosterMember throw, seed raw kv
    seedRawKv(
      'roster-import-b',
      JSON.stringify({
        id: 'roster-import-b',
        name: 'Alpha',
        role: 'worker',
        skillIds: [],
        groupId: 'eng'
      })
    )
    seedRawKv('bad-json', '{ not valid json')

    const report = migrateRosterToRegistry({
      dryRun: true,
      groupToDepartment: { eng: { code: 'engineering', name: 'Engineering' } },
      roleToPosition: {
        worker: { departmentCode: 'engineering', title: 'Worker', level: 'specialist' }
      },
      bots: fakeBotsDep(['alpha'])
    })

    expect(report.totalMembers).toBe(2) // listRosterMembers chỉ 2 valid
    expect(report.invalidJson).toBe(1)
    expect(report.duplicateNames).toBe(2) // cả 2 member nằm trong nhóm tên trùng
    expect(report.unresolved.some((u) => u.kind === 'conflict' && u.origin.includes('alpha'))).toBe(
      true
    )
  })
})
