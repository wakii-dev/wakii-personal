// BO-008 test — bootstrapCeoBot idempotent (registry rỗng → register + audit;
// đã có → no-op), captain identity không bị đụng, charter §4.1/§4.2 chứa mục
// chính. Bots dep là seam (fake) theo seed-worker-bots pattern; runtime thật
// BotController.create verify tay (spec BO-008 ràng buộc "test bằng seam").
// Import đầu tiên: test env đặt ORCA_APP_DATA/WAKII_CLAUDE_HOME về temp TRƯỚC
// khi team-db cache home thật; import module test ĐỘNG trong test/hook.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import type { BotController } from '../bots/bot-controller'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

let botsRoot = ''
const created: { name: string; seed?: unknown }[] = []
const botsOnList: Bot[] = []

/** Fake Bots system: list/create theo Pick<BotController, 'list'|'create'>.
 *  Bot folder là folder con của botsRoot — SOUL.md ghi thật ra temp disk. */
function seedFakeBots(entries: { name: string; folder: string; soul?: string }[]): void {
  for (const entry of entries) {
    const bot = { id: entry.folder, name: entry.name, folder: entry.folder } as Bot
    botsOnList.push(bot)
    if (entry.soul !== undefined) {
      mkdirSync(join(botsRoot, entry.folder), { recursive: true })
      writeFileSync(join(botsRoot, entry.folder, 'SOUL.md'), entry.soul)
    }
  }
}

function fakeBots(): Pick<BotController, 'list' | 'create'> {
  return {
    list: () => botsOnList,
    create: async (input) => {
      created.push({ name: input.name, seed: input.seed })
      const bot = {
        id: `bot-${created.length}`,
        name: input.name,
        folder: `folder-${created.length}`
      } as Bot
      botsOnList.push(bot)
      return bot
    }
  }
}

function ceoSoul(): string {
  return readFileSync(join(botsRoot, 'folder-1', 'SOUL.md'), 'utf8')
}

function captainSoul(): string {
  return readFileSync(join(botsRoot, 'captain-home', 'SOUL.md'), 'utf8')
}

async function wipeRegistry(): Promise<void> {
  const { withTeamDbVal } = await import('./lib/team-db.mjs')
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM kv WHERE key LIKE ?').run('team.chat.botseat.%')
    return true
  }, false)
}

async function load() {
  return {
    bootstrap: await import('./ceo-bot-bootstrap'),
    registry: await import('./company-bot-registry')
  }
}

beforeEach(async () => {
  botsRoot = mkdtempSync(join(tmpdir(), 'bo008-bots-'))
  created.length = 0
  botsOnList.length = 0
  await wipeRegistry()
})

afterAll(() => {
  rmSync(botsRoot, { recursive: true, force: true })
})

describe('bootstrapCeoBot', () => {
  it('registry rỗng → tạo identity + register + audit, charter §4.1 vào SOUL', async () => {
    const { bootstrap, registry } = await load()
    const report = await bootstrap.bootstrapCeoBot({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ registry: 'registered', botIdentity: 'created', charter: 'written' })
    expect(created).toHaveLength(1)
    expect(created[0]?.name).toBe('CEO')
    expect(registry.getBot('ceo')).toMatchObject({
      botId: 'ceo',
      identityRef: 'bots:ceo',
      source: 'native'
    })
    const audit = registry.listAuditEvents('bot', 'ceo')
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ action: 'register', actor: 'bootstrap', subjectId: 'ceo' })
    const soul = ceoSoul()
    // Assert mục charter, không assert nguyên văn (spec ràng buộc test).
    for (const section of ['## Charter', 'Mission', 'Owns', 'May', 'Must escalate', 'Must not']) {
      expect(soul).toContain(section)
    }
  })

  it('gọi lần 2 → no-op không nhân bản: không create, không audit mới, SOUL nguyên vẹn', async () => {
    const { bootstrap, registry } = await load()
    const deps = { bots: fakeBots(), botsRoot }
    await bootstrap.bootstrapCeoBot(deps)
    const soulBefore = ceoSoul()
    const auditBefore = registry.listAuditEvents('bot', 'ceo')
    const report = await bootstrap.bootstrapCeoBot(deps)
    expect(report).toEqual({ registry: 'exists', botIdentity: 'kept', charter: 'skipped' })
    expect(created).toHaveLength(1)
    expect(registry.listAuditEvents('bot', 'ceo')).toHaveLength(auditBefore.length)
    expect(ceoSoul()).toBe(soulBefore)
  })

  it('registry đã có ceo → no-op, không đụng Bots', async () => {
    const { bootstrap, registry } = await load()
    registry.registerBot({ botId: 'ceo', source: 'native', actor: 'setup' })
    const report = await bootstrap.bootstrapCeoBot({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ registry: 'exists', botIdentity: 'kept', charter: 'skipped' })
    expect(created).toHaveLength(0)
    expect(registry.listAuditEvents('bot', 'ceo')).toHaveLength(1) // audit của setup, không phải bootstrap
  })

  it('Bots đã có bot CEO (registry chưa có) → reuse identity, không nhân bản bot mới', async () => {
    const { bootstrap, registry } = await load()
    const oldSoul =
      '# CEO\n\nĐiều hành công ty theo owner giao.\n\n## How I work\n\n- Does: điều phối.\n'
    seedFakeBots([{ name: 'CEO', folder: 'folder-1', soul: oldSoul }])
    const report = await bootstrap.bootstrapCeoBot({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ registry: 'registered', botIdentity: 'reused', charter: 'written' })
    expect(created).toHaveLength(0)
    const soul = ceoSoul()
    expect(soul.startsWith(oldSoul.trimEnd())).toBe(true) // nội dung cũ giữ nguyên làm prefix
    expect(soul).toContain('## Charter')
    expect(registry.getBot('ceo')).not.toBeNull()
  })

  it('SOUL CEO đã có Charter → giữ nguyên, không ghi đè owner content', async () => {
    const { bootstrap } = await load()
    const ownerSoul = '# CEO\n\nTôi tự viết charter rồi.\n\n## Charter\n\n### Mission\nCủa tôi.\n'
    seedFakeBots([{ name: 'CEO', folder: 'folder-1', soul: ownerSoul }])
    const report = await bootstrap.bootstrapCeoBot({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ registry: 'registered', botIdentity: 'reused', charter: 'present' })
    expect(ceoSoul()).toBe(ownerSoul)
  })

  it('captain identity không bị đụng khi bootstrap CEO', async () => {
    const { bootstrap, registry } = await load()
    const captainSoulBefore = '# Captain\n\nĐiều phối worker.\n'
    seedFakeBots([{ name: 'Captain', folder: 'captain-home', soul: captainSoulBefore }])
    registry.registerBot({ botId: 'captain', source: 'native', actor: 'setup' })
    await bootstrap.bootstrapCeoBot({ bots: fakeBots(), botsRoot })
    expect(registry.getBot('captain')).toMatchObject({ botId: 'captain', source: 'native' })
    expect(captainSoul()).toBe(captainSoulBefore) // bootstrap CEO không đụng SOUL captain
    const captainAudit = registry.listAuditEvents('bot', 'captain')
    expect(captainAudit).toHaveLength(1)
    expect(captainAudit[0]).toMatchObject({ actor: 'setup' }) // không thêm audit captain
  })
})

describe('supplementCaptainCharter', () => {
  it('captain có SOUL → bổ sung charter §4.2, giữ nguyên phần charter cũ', async () => {
    const { bootstrap } = await load()
    const oldSoul = '# Captain\n\nĐiều phối worker.\n\n## How I work\n\n- Does: dispatch.\n'
    seedFakeBots([{ name: 'Captain', folder: 'captain-home', soul: oldSoul }])
    const report = await bootstrap.supplementCaptainCharter({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ captain: 'supplemented' })
    const soul = captainSoul()
    expect(soul.startsWith(oldSoul.trimEnd())).toBe(true)
    for (const item of [
      'Load Company Context',
      'Routing',
      'Coordination',
      'Execution',
      'Reporting'
    ]) {
      expect(soul).toContain(item)
    }
    expect(soul).toContain('## Company charter (BO-008)')
  })

  it('idempotent: chạy lại → present, không nhân bản section', async () => {
    const { bootstrap } = await load()
    seedFakeBots([{ name: 'Captain', folder: 'captain-home', soul: '# Captain\n\nHi.\n' }])
    const deps = { bots: fakeBots(), botsRoot }
    await bootstrap.supplementCaptainCharter(deps)
    const report = await bootstrap.supplementCaptainCharter(deps)
    expect(report).toEqual({ captain: 'present' })
    expect(captainSoul().match(/## Company charter \(BO-008\)/g)).toHaveLength(1)
  })

  it('không có bot captain → not-found, không throw, không tạo Captain mới', async () => {
    const { bootstrap } = await load()
    const report = await bootstrap.supplementCaptainCharter({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ captain: 'not-found' })
    expect(created).toHaveLength(0)
  })

  it('bot captain có nhưng SOUL thiếu → not-found', async () => {
    const { bootstrap } = await load()
    seedFakeBots([{ name: 'captain', folder: 'captain-home' }])
    const report = await bootstrap.supplementCaptainCharter({ bots: fakeBots(), botsRoot })
    expect(report).toEqual({ captain: 'not-found' })
  })
})
