// Acceptance tests RED — Company roster phase đầu (task_33da03e5dc3f, slice 1):
// danh mục nhân sự bot tập trung cấp công ty, kv team-chat DB. Member tham
// chiếu skill catalog (skillIds) + assignment bot→group là dữ liệu riêng
// (groupId null = pool công ty). Module impl chưa tồn tại → RED
// "Cannot find module './company-roster'" là RED ĐÚNG (thiếu implementation).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { getTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import type { CompanyRosterMember } from '../../shared/company/company-roster-types'

const SKILLS = ['test-authoring', 'senior-backend']

function member(overrides: Partial<CompanyRosterMember> = {}): CompanyRosterMember {
  return {
    id: createNonSecureContextUuid(),
    name: 'scout',
    role: 'worker',
    skillIds: [...SKILLS],
    groupId: null,
    ...overrides
  }
}

function readKv(key: string): unknown {
  return withTeamDbVal((db) => getTeamKv(db, key), null)
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác (không nằm FRESH_DB_PER_TEST_FILES) — tự
// dọn prefix roster trước mỗi test để assert isolation đúng.
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.roster.member.%')
    return true
  }, false)
})

describe('Company roster — danh mục nhân sự bot tập trung cấp công ty', () => {
  it('tuyển member: kv company.roster.member.<id> = JSON member, đọc ngược đủ trường', async () => {
    const roster = await import('./company-roster')
    const m = member({ name: 'forge', role: 'builder' })
    roster.upsertRosterMember(m)

    expect(readKv(`company.roster.member.${m.id}`)).toEqual(m)
    expect(roster.getRosterMember(m.id)).toEqual(m)
  })

  it('trùng tên (lower-case) khác id bị chặn — danh mục không nhân bản nhân sự', async () => {
    const roster = await import('./company-roster')
    roster.upsertRosterMember(member({ name: 'scout' }))
    expect(() => roster.upsertRosterMember(member({ name: 'Scout' }))).toThrow()
    // Cùng id (update lại member) thì cho phép — đổi role/skill là UPDATE
    expect(() => roster.upsertRosterMember(member({ id: 'same-id', name: 'mason' }))).not.toThrow()
    roster.upsertRosterMember(member({ id: 'same-id', name: 'mason', role: 'qa' }))
    expect(roster.getRosterMember('same-id')?.role).toBe('qa')
  })

  it('list member: đủ member đã tuyển, sắp theo tên; danh mục rỗng trả mảng rỗng', async () => {
    const roster = await import('./company-roster')
    expect(roster.listRosterMembers()).toEqual([])
    roster.upsertRosterMember(member({ name: 'weaver' }))
    roster.upsertRosterMember(member({ name: 'scout' }))
    const names = roster.listRosterMembers().map((m) => m.name)
    expect(names).toEqual(['scout', 'weaver'])
  })

  it('giao phó xuống phòng: assign cập nhật groupId, KHÔNG đụng trường khác', async () => {
    const roster = await import('./company-roster')
    const m = member({ name: 'smith', groupId: null })
    roster.upsertRosterMember(m)
    expect(roster.assignMemberToGroup(m.id, 'group-orca')).toBe(true)
    const after = roster.getRosterMember(m.id)
    expect(after?.groupId).toBe('group-orca')
    expect(after?.name).toBe('smith')
    expect(after?.skillIds).toEqual(SKILLS)
  })

  it('thu về pool: assign groupId null; member không tồn tại trả false', async () => {
    const roster = await import('./company-roster')
    const m = member({ name: 'warden', groupId: 'group-orca' })
    roster.upsertRosterMember(m)
    expect(roster.assignMemberToGroup(m.id, null)).toBe(true)
    expect(roster.getRosterMember(m.id)?.groupId).toBeNull()
    expect(roster.assignMemberToGroup('missing-id', 'group-orca')).toBe(false)
  })

  it('xuất viện: remove xoá kv — remove lần 2 trả false', async () => {
    const roster = await import('./company-roster')
    const m = member({ name: 'temp' })
    roster.upsertRosterMember(m)
    expect(roster.removeRosterMember(m.id)).toBe(true)
    expect(roster.getRosterMember(m.id)).toBeNull()
    expect(roster.removeRosterMember(m.id)).toBe(false)
  })
})
