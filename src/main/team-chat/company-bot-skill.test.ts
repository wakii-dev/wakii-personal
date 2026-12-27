// BO-010A acceptance tests — company_bot_skills association + evidence
// provenance. KHÔNG suy permission (BO-011 lo sau) — slice này chỉ
// association + evidence + audit. Evidence rule §14.3: confidence 'verified'
// chỉ giữ khi evidenceRef non-empty — rỗng → ép 'unverified'.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withTeamDbVal } from './lib/team-db.mjs'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác — tự dọn bảng v18 + audit + registry
// (seed bot qua registerBot khi cần) trước mỗi test để assert isolation.
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_bot_skills').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    return true
  }, false)
})

describe('BotSkill — grant/read round-trip', () => {
  it('grant → getBotSkill round-trip đủ trường; confidence mặc định unverified', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })

    const granted = svc.grantBotSkill({
      botId: 'b1',
      skillId: 'a-skill',
      source: 'native',
      actor: 'ceo'
    })
    expect(granted.botId).toBe('b1')
    expect(granted.skillId).toBe('a-skill')
    expect(granted.source).toBe('native')
    expect(granted.confidence).toBe('unverified') // mặc định
    expect(granted.proficiency).toBeNull()
    expect(granted.evidenceRef).toBeNull()
    expect(granted.createdAt).toBeGreaterThan(0)
    expect(granted.updatedAt).toBe(granted.createdAt)

    expect(svc.getBotSkill('b1', 'a-skill')).toEqual(granted)
    expect(svc.getBotSkill('b1', 'missing-skill')).toBeNull()
    expect(svc.getBotSkill('ghost-bot', 'a-skill')).toBeNull()
  })

  it('evidenceRef rỗng + confidence verified input → ÉP unverified (rule §14.3)', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })

    const granted = svc.grantBotSkill({
      botId: 'b1',
      skillId: 'a-skill',
      source: 'owner',
      confidence: 'verified',
      evidenceRef: '',
      actor: 'ceo'
    })
    expect(granted.confidence).toBe('unverified')
    expect(svc.getBotSkill('b1', 'a-skill')?.confidence).toBe('unverified')
  })

  it('evidenceRef non-empty + confidence verified → GIỮ verified', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })

    const granted = svc.grantBotSkill({
      botId: 'b1',
      skillId: 'a-skill',
      source: 'owner',
      confidence: 'verified',
      evidenceRef: 'ticket:BO-010A-1',
      proficiency: 'senior',
      actor: 'ceo'
    })
    expect(granted.confidence).toBe('verified')
    expect(granted.evidenceRef).toBe('ticket:BO-010A-1')
    expect(granted.proficiency).toBe('senior')
  })

  it('duplicate (bot, skill) → throw', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    svc.grantBotSkill({ botId: 'b1', skillId: 'a-skill', source: 'native', actor: 'ceo' })
    expect(() =>
      svc.grantBotSkill({ botId: 'b1', skillId: 'a-skill', source: 'owner', actor: 'ceo' })
    ).toThrow()
  })

  it('botId không trong registry → throw missing; FK là lưới cuối', async () => {
    const svc = await import('./company-bot-skill')
    expect(() =>
      svc.grantBotSkill({ botId: 'ghost-bot', skillId: 'a-skill', source: 'native', actor: 'ceo' })
    ).toThrow()
  })

  it('skillId sai format → throw NGOÀI DB; source lạ → throw', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    expect(() =>
      svc.grantBotSkill({ botId: 'b1', skillId: 'bad skill!', source: 'native', actor: 'ceo' })
    ).toThrow()
    expect(() =>
      svc.grantBotSkill({ botId: 'b1', skillId: 'a-skill', source: 'ghost' as never, actor: 'ceo' })
    ).toThrow()
    expect(() =>
      svc.grantBotSkill({ botId: '', skillId: 'a-skill', source: 'native', actor: 'ceo' })
    ).toThrow()
    expect(() =>
      svc.grantBotSkill({ botId: 'b1', skillId: 'a-skill', source: 'native', actor: '  ' })
    ).toThrow()
  })
})

describe('BotSkill — revoke', () => {
  it('revoke → row mất + audit revoke có beforeJson; revoke lần 2 → throw', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    const granted = svc.grantBotSkill({
      botId: 'b1',
      skillId: 'a-skill',
      source: 'native',
      actor: 'ceo'
    })

    svc.revokeBotSkill('b1', 'a-skill', 'ceo')
    expect(svc.getBotSkill('b1', 'a-skill')).toBeNull()

    const events = svc.listAuditEvents('bot_skill', 'b1:a-skill')
    const revoke = events.find((e) => e.action === 'revoke')
    expect(revoke).toBeDefined()
    expect(JSON.parse(revoke?.beforeJson ?? '{}')).toEqual(granted)
    expect(revoke?.afterJson).toBeNull()

    expect(() => svc.revokeBotSkill('b1', 'a-skill', 'ceo')).toThrow()
  })
})

describe('BotSkill — list', () => {
  it('listBotSkills(botId) theo bot và listBotSkills() toàn bộ — ORDER BY bot_id, skill_id', async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    reg.registerBot({ botId: 'b2', source: 'native', actor: 'seed' })
    svc.grantBotSkill({ botId: 'b2', skillId: 'z-skill', source: 'native', actor: 'ceo' })
    svc.grantBotSkill({ botId: 'b1', skillId: 'b-skill', source: 'native', actor: 'ceo' })
    svc.grantBotSkill({ botId: 'b1', skillId: 'a-skill', source: 'native', actor: 'ceo' })

    expect(svc.listBotSkills('b1').map((s) => s.skillId)).toEqual(['a-skill', 'b-skill'])
    expect(svc.listBotSkills('b2').map((s) => s.skillId)).toEqual(['z-skill'])
    expect(svc.listBotSkills().map((s) => [s.botId, s.skillId])).toEqual([
      ['b1', 'a-skill'],
      ['b1', 'b-skill'],
      ['b2', 'z-skill']
    ])
  })
})

describe('BotSkill — audit grant', () => {
  it("audit action 'grant' subjectType 'bot_skill' subjectId 'botId:skillId' qua listAuditEvents", async () => {
    const reg = await import('./company-bot-registry')
    const svc = await import('./company-bot-skill')
    reg.registerBot({ botId: 'b1', source: 'native', actor: 'seed' })
    const granted = svc.grantBotSkill({
      botId: 'b1',
      skillId: 'a-skill',
      source: 'legacy-roster',
      evidenceRef: 'legacy-roster:m1',
      actor: 'skill-migration'
    })

    const events = svc.listAuditEvents('bot_skill', 'b1:a-skill')
    expect(events).toHaveLength(1)
    const ev = events[0]
    expect(ev.action).toBe('grant')
    expect(ev.actor).toBe('skill-migration')
    expect(ev.subjectType).toBe('bot_skill')
    expect(ev.subjectId).toBe('b1:a-skill')
    expect(ev.beforeJson).toBeNull()
    expect(JSON.parse(ev.afterJson ?? '{}')).toEqual(granted)
  })
})

describe('Migration v18 — company_bot_skills', () => {
  it('mở DB mới: đủ bảng + index; chạy migration lần 2 → no-op, dữ liệu giữ nguyên', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo010a-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name = 'company_bot_skills')
                OR (type='index' AND name = 'idx_company_bot_skills_skill')
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual(['company_bot_skills', 'idx_company_bot_skills_skill'])

      db1
        .prepare(
          `INSERT INTO company_bot_registry (bot_id, identity_ref, source, status, created_at, updated_at)
           VALUES ('mig-bot', 'mig-identity', 'native', 'active', 1, 1)`
        )
        .run()
      db1
        .prepare(
          `INSERT INTO company_bot_skills (bot_id, skill_id, source, confidence, proficiency, evidence_ref, created_at, updated_at)
           VALUES ('mig-bot', 'mig-skill', 'native', 'unverified', NULL, NULL, 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2
          .prepare('SELECT bot_id, skill_id FROM company_bot_skills WHERE bot_id = ?')
          .get('mig-bot')
      ).toEqual({ bot_id: 'mig-bot', skill_id: 'mig-skill' })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 18').get()).toEqual(
        {
          version: 18
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
