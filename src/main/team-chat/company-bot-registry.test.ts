// BO-004 acceptance tests — Bot Registry adapter + canonical botId mapping.
// Đọc: getBot/listBots/resolveIdentity (exact lookup, KHÔNG suy luận từ tên).
// Mutation: registerBot/setBotStatus + audit event ATOMIC mỗi mutation.
// Bootstrap: seed native từ ghế bot kv hiện có; unresolved chỉ báo cáo.
// Migration v14: mở/đóng DB mới — bảng tồn tại, idempotent, dữ liệu giữ nguyên.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setBotSeat } from './bot-seat-map'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { CompanyBotRecord } from '../../shared/company/company-bot-types'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác (không nằm FRESH_DB_PER_TEST_FILES) — tự
// dọn prefix registry/audit + kv ghế bot trước mỗi test để assert isolation.
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('team.chat.botseat.%')
    return true
  }, false)
})

describe('Bot Registry — đọc qua adapter', () => {
  it('registerBot → getBot round-trip đủ trường (status mặc định active)', async () => {
    const reg = await import('./company-bot-registry')
    const created = reg.registerBot({ botId: 'smith', source: 'native', actor: 'bootstrap' })
    expect(created.status).toBe('active')
    expect(created.identityRef).toBe('bots:smith')
    expect(created.source).toBe('native')

    const got = reg.getBot('smith')
    expect(got).toEqual(created)
    expect(reg.getBot('missing-bot')).toBeNull()
  })

  it('listBots: đủ bot đã đăng ký, sắp theo botId; registry rỗng trả mảng rỗng', async () => {
    const reg = await import('./company-bot-registry')
    expect(reg.listBots()).toEqual([])
    reg.registerBot({ botId: 'weaver', source: 'native', actor: 'bootstrap' })
    reg.registerBot({ botId: 'smith', source: 'adopted', actor: 'ceo' })
    const ids = reg.listBots().map((b: CompanyBotRecord) => b.botId)
    expect(ids).toEqual(['smith', 'weaver'])
  })

  it('resolveIdentity: exact lookup theo identity_ref — KHÔNG suy luận botId từ tên', async () => {
    const reg = await import('./company-bot-registry')
    reg.registerBot({ botId: 'smith', source: 'native', actor: 'bootstrap' })
    expect(reg.resolveIdentity('bots:smith')?.botId).toBe('smith')
    // tên/fragment không phải identity_ref — KHÔNG đoán (plan §7.4)
    expect(reg.resolveIdentity('smith')).toBeNull()
    expect(reg.resolveIdentity('bots:missing')).toBeNull()
    expect(reg.botIdFromIdentityRef('bots:smith')).toBe('smith')
    expect(reg.botIdFromIdentityRef('smith')).toBeNull()
    expect(reg.botIdFromIdentityRef('bots:')).toBeNull()
  })
})

describe('Bot Registry — unique constraint', () => {
  it('trùng identity_ref (botId khác) bị chặn — 1 identity 1 record', async () => {
    const reg = await import('./company-bot-registry')
    reg.registerBot({ botId: 'smith', source: 'native', actor: 'bootstrap' })
    expect(() =>
      reg.registerBot({
        botId: 'smith-clone',
        source: 'native',
        identityRef: 'bots:smith',
        actor: 'x'
      })
    ).toThrow()
  })

  it('trùng botId (identity mặc định trùng) bị chặn', async () => {
    const reg = await import('./company-bot-registry')
    reg.registerBot({ botId: 'smith', source: 'native', actor: 'bootstrap' })
    expect(() => reg.registerBot({ botId: 'smith', source: 'adopted', actor: 'x' })).toThrow()
  })

  it('input không hợp lệ (botId rỗng, source lạ) throw NGOÀI DB — val không nuốt lỗi', async () => {
    const reg = await import('./company-bot-registry')
    expect(() => reg.registerBot({ botId: '  ', source: 'native', actor: 'x' })).toThrow()
    expect(() =>
      reg.registerBot({ botId: 'smith', source: 'ghost' as never, actor: 'x' })
    ).toThrow()
  })
})

describe('Bot Registry — audit on mutation', () => {
  it('register ghi audit action register: before null, after = record JSON', async () => {
    const reg = await import('./company-bot-registry')
    const created = reg.registerBot({ botId: 'smith', source: 'native', actor: 'ceo' })
    const events = reg.listAuditEvents('bot', 'smith')
    expect(events).toHaveLength(1)
    const ev = events[0]
    expect(ev.action).toBe('register')
    expect(ev.actor).toBe('ceo')
    expect(ev.subjectType).toBe('bot')
    expect(ev.subjectId).toBe('smith')
    expect(ev.beforeJson).toBeNull()
    expect(JSON.parse(ev.afterJson ?? '{}')).toEqual(created)
  })

  it('setBotStatus ghi audit before/after; ĐỌC lại đúng status mới', async () => {
    const reg = await import('./company-bot-registry')
    const created = reg.registerBot({ botId: 'scout', source: 'native', actor: 'bootstrap' })
    const after = reg.setBotStatus('scout', 'suspended', 'ceo')
    expect(after.status).toBe('suspended')
    expect(after.updatedAt).toBeGreaterThanOrEqual(created.createdAt)
    expect(reg.getBot('scout')?.status).toBe('suspended')

    const events = reg.listAuditEvents('bot', 'scout')
    expect(events).toHaveLength(2) // register + set_status
    const setStatus = events.find((e) => e.action === 'set_status')
    expect(setStatus?.actor).toBe('ceo')
    expect(JSON.parse(setStatus?.beforeJson ?? '{}').status).toBe('active')
    expect(JSON.parse(setStatus?.afterJson ?? '{}').status).toBe('suspended')
  })

  it('setBotStatus cùng status = no-op: KHÔNG thêm audit (không phải mutation)', async () => {
    const reg = await import('./company-bot-registry')
    reg.registerBot({ botId: 'forge', source: 'native', actor: 'bootstrap' })
    reg.setBotStatus('forge', 'active', 'ceo')
    const events = reg.listAuditEvents('bot', 'forge')
    expect(events).toHaveLength(1) // chỉ register
  })

  it('setBotStatus bot không tồn tại → throw; listAuditEvents filter đúng subject', async () => {
    const reg = await import('./company-bot-registry')
    expect(() => reg.setBotStatus('ghost', 'retired', 'ceo')).toThrow()
    reg.registerBot({ botId: 'a-bot', source: 'native', actor: 'bootstrap' })
    reg.registerBot({ botId: 'b-bot', source: 'native', actor: 'bootstrap' })
    expect(reg.listAuditEvents('bot', 'a-bot')).toHaveLength(1)
    expect(reg.listAuditEvents('bot')).toHaveLength(2)
    expect(reg.listAuditEvents().length).toBe(2)
  })
})

describe('Bot Registry — bootstrap seed từ ghế bot hiện có', () => {
  it('registry rỗng → seed native distinct botId từ listAllBotSeats; audit per bot', async () => {
    const reg = await import('./company-bot-registry')
    setBotSeat('room-a', 'seat-1', 'smith')
    setBotSeat('room-b', 'seat-2', 'smith') // trùng bot, ghế khác → 1 record
    setBotSeat('room-a', 'seat-3', 'weaver')

    const report = reg.bootstrapBotRegistry()
    expect(report.registered).toBe(2)
    expect(report.unresolved).toEqual([])
    const bots = reg.listBots()
    expect(bots.map((b) => [b.botId, b.source, b.status])).toEqual([
      ['smith', 'native', 'active'],
      ['weaver', 'native', 'active']
    ])
    expect(bots.map((b) => b.identityRef)).toEqual(['bots:smith', 'bots:weaver'])
    expect(reg.listAuditEvents('bot')).toHaveLength(2)
  })

  it('ghế botId không map được → unresolved trong report, KHÔNG tự active (plan §7.4)', async () => {
    const reg = await import('./company-bot-registry')
    setBotSeat('room-x', 'seat-1', 'smith')
    setBotSeat('room-x', 'seat-bad', 'null') // JSON "null" → String(null)='null'

    const report = reg.bootstrapBotRegistry()
    expect(report.registered).toBe(1)
    expect(report.unresolved).toEqual([
      {
        origin: 'kv:team.chat.botseat.room-x.seat-bad',
        reason: 'ghế trỏ botId không map được: "null"'
      }
    ])
    expect(reg.resolveIdentity('bots:null')).toBeNull()
  })

  it('registry ĐÃ có dữ liệu → bootstrap no-op {registered: 0}, không audit thêm', async () => {
    const reg = await import('./company-bot-registry')
    setBotSeat('room-a', 'seat-1', 'smith')
    reg.bootstrapBotRegistry()
    setBotSeat('room-c', 'seat-9', 'mason') // ghế mới sau seed — không re-seed
    const second = reg.bootstrapBotRegistry()
    expect(second).toEqual({ registered: 0, unresolved: [] })
    expect(reg.getBot('mason')).toBeNull()
    expect(reg.listAuditEvents('bot')).toHaveLength(1)
  })
})

describe('Migration v14 — company_bot_registry + company_audit_events', () => {
  it('mở DB mới: đủ bảng + index; đóng mở lại: idempotent, dữ liệu giữ nguyên', async () => {
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'bo004-migration-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      const db1 = initTeamDb(dbPath)
      const names = (
        db1
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE (type='table' AND name IN ('company_bot_registry','company_audit_events'))
                OR (type='index' AND name = 'idx_audit_subject')
             ORDER BY name`
          )
          .all() as { name: string }[]
      ).map((r) => r.name)
      expect(names).toEqual(['company_audit_events', 'company_bot_registry', 'idx_audit_subject'])

      db1
        .prepare(
          `INSERT INTO company_bot_registry (bot_id, identity_ref, source, status, created_at, updated_at)
           VALUES ('mig-bot', 'bots:mig-bot', 'native', 'active', 1, 1)`
        )
        .run()
      db1.close()

      const db2 = initTeamDb(dbPath) // lần 2: migration bỏ qua qua schema_migrations
      expect(
        db2.prepare('SELECT bot_id FROM company_bot_registry WHERE bot_id = ?').get('mig-bot')
      ).toEqual({ bot_id: 'mig-bot' })
      expect(db2.prepare('SELECT version FROM schema_migrations WHERE version = 14').get()).toEqual(
        {
          version: 14
        }
      )
      db2.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
