// Acceptance tests RED — Company HR IPC (task_33da03e5dc3f, slice 4):
// renderer đụng roster/catalog qua handlers thuần (không cần electron thật).
import { cleanupTeamChatWorkerTestEnv } from '../team-chat/team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { withTeamDbVal } from '../team-chat/lib/team-db.mjs'
import type { CompanyRosterMember } from '../../shared/company/company-roster-types'
import type { handleHireBots } from './company-hr'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.roster.%')
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.skill.%')
    return true
  }, false)
})

function member(name: string, overrides: Partial<CompanyRosterMember> = {}): CompanyRosterMember {
  return { id: `roster-${name}`, name, role: 'worker', skillIds: [], groupId: null, ...overrides }
}

function stubBots(existing: { id: string; name: string }[] = []) {
  const list = [...existing]
  return {
    enabled: () => true,
    list: () => list,
    create: vi.fn(async (input: { name: string }) => {
      const bot = { id: `bot-${input.name}`, name: input.name }
      list.push(bot)
      return bot
    })
  } as unknown as NonNullable<Parameters<typeof handleHireBots>[0]>
}

describe('Company HR IPC handlers — renderer surface cho roster + skill catalog', () => {
  it('roster list/upsert/assign/remove qua handlers, hình dạng trả về {ok, ...}', async () => {
    const hr = await import('./company-hr')
    expect(hr.handleRosterList()).toEqual({ ok: true, members: [] })

    expect(hr.handleRosterUpsert(member('scout'))).toEqual({ ok: true })
    // Tên trùng → ok:false kèm lỗi, không nổ renderer
    const dup = hr.handleRosterUpsert(member('scout', { id: 'other-id' }))
    expect(dup.ok).toBe(false)
    if (!dup.ok) {
      expect(String(dup.error)).toContain('đã có')
    }

    expect(hr.handleRosterAssign({ id: 'roster-scout', groupId: 'g1' })).toEqual({ ok: true })
    expect(hr.handleRosterAssign({ id: 'missing', groupId: 'g1' })?.ok).toBe(false)
    expect(hr.handleRosterList().members[0]?.groupId).toBe('g1')

    expect(hr.handleRosterRemove({ id: 'roster-scout' })).toEqual({ ok: true })
    expect(hr.handleRosterRemove({ id: 'roster-scout' })?.ok).toBe(false)
  })

  it('skill catalog list/set qua handlers; args hỏng trả ok:false không nổ', async () => {
    const hr = await import('./company-hr')
    expect(hr.handleSkillList()).toEqual({ ok: true, skills: [] })
    expect(
      hr.handleSkillSet({ name: 'test-authoring', enabled: false, source: 'bundled' })
    ).toEqual({ ok: true })
    expect(hr.handleSkillList().skills).toEqual([
      { name: 'test-authoring', enabled: false, source: 'bundled' }
    ])
    expect(hr.handleSkillSet(undefined)?.ok).toBe(false)
    expect(hr.handleSkillSet({ name: '', enabled: true, source: 'installed' })?.ok).toBe(false)
  })

  it('hireBots: tạo bot từ roster qua injected bots controller; bots thiếu → ok:false', async () => {
    const hr = await import('./company-hr')
    hr.handleRosterUpsert(member('scout'))
    hr.handleRosterUpsert(member('mason'))

    const bots = stubBots()
    const result = await hr.handleHireBots(bots)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.created).toEqual(['mason', 'scout'])
    }
    expect(vi.mocked(bots.create).mock.calls).toHaveLength(2)

    expect(await hr.handleHireBots(undefined)).toEqual({
      ok: false,
      error: 'company roster: bots controller chưa sẵn sàng'
    })
  })
})
