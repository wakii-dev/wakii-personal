// BO-010A acceptance tests — backfill roster skillIds → company_bot_skills.
// Convention BO-007: idempotent, dryRun, unresolved reporting, roster KV
// KHÔNG đụng (đọc thôi).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { BotController } from '../bots/bot-controller'
import type { Bot } from '../../shared/bot-types'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung — tự dọn bảng v18 + audit + registry + kv roster +
// kv catalog trước mỗi test.
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_bot_skills').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.roster.member.%')
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.skill.%')
    return true
  }, false)
})

async function setup() {
  const reg = await import('./company-bot-registry')
  const roster = await import('./company-roster')
  const catalog = await import('./company-skill-catalog')
  return { reg, roster, catalog }
}

describe('SkillMigration — backfill happy path', () => {
  it('member roster-import-b1 + registry bot b1 + skillIds [a-skill] → skillClaims=1, claim unverified + evidenceRef legacy-roster', async () => {
    const { reg, roster, catalog } = await setup()
    const mig = await import('./company-skill-migration')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    roster.upsertRosterMember({
      id: 'roster-import-b1',
      name: 'Bot One',
      role: 'worker',
      skillIds: ['a-skill'],
      groupId: null
    })
    catalog.setSkillCatalogEntry('a-skill', { enabled: true, source: 'bundled' })

    const report = mig.migrateRosterSkillsToBotSkills()
    expect(report.totalMembers).toBe(1)
    expect(report.skillClaims).toBe(1)
    expect(report.skippedExisting).toBe(0)
    expect(report.unresolved).toEqual([])

    const claim = svc.getBotSkill('b1', 'a-skill')
    expect(claim?.source).toBe('legacy-roster')
    expect(claim?.confidence).toBe('unverified')
    expect(claim?.evidenceRef).toBe('legacy-roster:roster-import-b1')
  })

  it('run 2 lần → skippedExisting=1, skillClaims=0 (idempotent)', async () => {
    const { reg, roster, catalog } = await setup()
    const mig = await import('./company-skill-migration')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    roster.upsertRosterMember({
      id: 'roster-import-b1',
      name: 'Bot One',
      role: 'worker',
      skillIds: ['a-skill'],
      groupId: null
    })
    catalog.setSkillCatalogEntry('a-skill', { enabled: true, source: 'bundled' })

    mig.migrateRosterSkillsToBotSkills()
    const second = mig.migrateRosterSkillsToBotSkills()
    expect(second.skillClaims).toBe(0)
    expect(second.skippedExisting).toBe(1)
    expect(second.unresolved).toEqual([])
  })

  it('dryRun → report mô phỏng nhưng KHÔNG có row', async () => {
    const { reg, roster, catalog } = await setup()
    const mig = await import('./company-skill-migration')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    roster.upsertRosterMember({
      id: 'roster-import-b1',
      name: 'Bot One',
      role: 'worker',
      skillIds: ['a-skill'],
      groupId: null
    })
    catalog.setSkillCatalogEntry('a-skill', { enabled: true, source: 'bundled' })

    const report = mig.migrateRosterSkillsToBotSkills({ dryRun: true })
    expect(report.dryRun).toBe(true)
    expect(report.skillClaims).toBe(1)
    expect(svc.getBotSkill('b1', 'a-skill')).toBeNull()
  })
})

describe('SkillMigration — unresolved', () => {
  it('skillId không có trong catalog (kv trống + provider root rỗng) → unresolved skill', async () => {
    const { reg, roster } = await setup()
    const mig = await import('./company-skill-migration')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    roster.upsertRosterMember({
      id: 'roster-import-b1',
      name: 'Bot One',
      role: 'worker',
      skillIds: ['ghost-skill'],
      groupId: null
    })

    const report = mig.migrateRosterSkillsToBotSkills()
    expect(report.skillClaims).toBe(0)
    expect(report.unresolved).toEqual([
      {
        kind: 'skill',
        origin: 'roster-import-b1:ghost-skill',
        reason: 'skill "ghost-skill" không có trong catalog và mọi provider root'
      }
    ])
    expect(svc.getBotSkill('b1', 'ghost-skill')).toBeNull()
  })

  it('member.id không khớp regex → unresolved identity', async () => {
    const { roster } = await setup()
    const mig = await import('./company-skill-migration')
    roster.upsertRosterMember({
      id: 'plain-id',
      name: 'Plain Bot',
      role: 'worker',
      skillIds: ['a-skill'],
      groupId: null
    })

    const report = mig.migrateRosterSkillsToBotSkills()
    expect(report.unresolved).toEqual([
      {
        kind: 'identity',
        origin: 'plain-id',
        reason:
          'member.id không khớp /^roster-import-(.+)$/ hoặc botId không có trong registry/Bots.list()'
      }
    ])
  })

  it('lỗi grant (bot không registry) → unresolved conflict, không crash', async () => {
    const { roster, catalog } = await setup()
    const mig = await import('./company-skill-migration')
    // bots.list() trả bot b1 nhưng registry TRỐNG → resolveBotId pass, grant throw
    const bots: Pick<BotController, 'enabled' | 'list'> = {
      enabled: () => true,
      // Chỉ id được đọc (resolveBotId), phần còn lại của Bot không cần.
      list: () => [{ id: 'b1', name: 'B1' } as Bot]
    }
    roster.upsertRosterMember({
      id: 'roster-import-b1',
      name: 'Bot One',
      role: 'worker',
      skillIds: ['a-skill'],
      groupId: null
    })
    catalog.setSkillCatalogEntry('a-skill', { enabled: true, source: 'bundled' })

    const report = mig.migrateRosterSkillsToBotSkills({ bots })
    expect(report.unresolved.some((u) => u.kind === 'conflict')).toBe(true)
  })
})

describe('SkillMigration — roster KV nguyên vẹn', () => {
  it('roster kv member GIỮ NGUYÊN sau run (so JSON trước/sau)', async () => {
    const { reg, roster, catalog } = await setup()
    const mig = await import('./company-skill-migration')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    const member = {
      id: 'roster-import-b1',
      name: 'Bot One',
      role: 'worker',
      skillIds: ['a-skill'],
      groupId: null
    }
    roster.upsertRosterMember(member)
    catalog.setSkillCatalogEntry('a-skill', { enabled: true, source: 'bundled' })

    const before = withTeamDbVal(
      (db) =>
        db
          .prepare('SELECT value FROM kv WHERE key = ?')
          .get('company.roster.member.roster-import-b1') as { value?: unknown } | undefined,
      undefined
    )
    mig.migrateRosterSkillsToBotSkills()
    const after = withTeamDbVal(
      (db) =>
        db
          .prepare('SELECT value FROM kv WHERE key = ?')
          .get('company.roster.member.roster-import-b1') as { value?: unknown } | undefined,
      undefined
    )
    expect(after).toEqual(before)
    expect(JSON.parse(String(after?.value))).toEqual(member)
  })
})
