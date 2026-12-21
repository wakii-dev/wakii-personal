// Feature: auto-seed worker bots lúc app startup (spec ~/.claude/chat/specs/seed-worker-bots.md).
// Roster mirror → bots store, seed exclusive: bot đã tồn tại KHÔNG bị đụng.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTestStores, createStore, testState } from '../persistence/persistence-test-harness'
import type { Store } from '../persistence/loading-store/store'
import { RuntimeProjectGroupController } from '../runtime/repositories/runtime-project-group-controller'
import type { Bot } from '../../shared/bot-types'
import { parseBotAvatar } from '../../shared/bot-avatar'
import { BotController, type BotControllerDependencies } from './bot-controller'
import { botsRootFolder, localBotHomeFilesystem } from './bot-home'
import { ensureWorkerBots } from './seed-worker-bots'

const osHome = vi.hoisted(() => ({ dir: '' }))
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  homedir: () => osHome.dir
}))
vi.mock('electron', () => ({ app: { getPath: () => testState.dir } }))
vi.mock('../ssh/config/ssh-config-parser', () => ({
  loadUserSshConfig: vi.fn(() => []),
  sshConfigHostsToTargets: vi.fn(() => [])
}))
vi.mock('../telemetry/client', () => ({ track: vi.fn() }))

const BRIEF_TEXT = `---
display: Smith
name: be-dev
description: Backend dev agent cho boilerplate — mọi việc trong services/.
tools: Read, Grep
---

# BE-DEV — Backend dev

## Bạn làm gì
`

const ROSTER: {
  members: { av: string; nm: string; ti: string }[]
  teamChat: { agents: Record<string, { brief: string; role: string; skills?: string }> }
} = {
  members: [
    { av: '🧭', nm: 'captain', ti: 'Điều phối (PM)' },
    { av: '🔨', nm: 'smith', ti: 'BE Developer' },
    { av: '🧵', nm: 'weaver', ti: 'FE Developer' },
    { av: '🧱', nm: 'mason', ti: 'QA / Tests' }
  ],
  teamChat: {
    agents: {
      smith: { brief: '.claude/agents/be-dev.md', role: 'BE Developer — API, DB' },
      // brief trỏ file không có → bot vẫn tạo, không có dòng Does
      weaver: { brief: '.claude/agents/missing.md', role: 'FE Developer — UI' }
      // mason: không có trong teamChat.agents → purpose lấy ti của member
    }
  }
}

describe('ensureWorkerBots', () => {
  let store: Store
  let bots: BotController
  let rosterPath: string
  let home: string
  let log: ReturnType<typeof vi.fn<(line: string) => void>>
  const seed = () => ensureWorkerBots({ bots, rosterPath, home, log })
  const soulOf = (name: string) => readFileSync(join(botsRootFolder(), name, 'SOUL.md'), 'utf8')

  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-seed-bots-profile-'))
    osHome.dir = mkdtempSync(join(tmpdir(), 'orca-seed-bots-home-'))
    store = createStore()
    home = osHome.dir
    mkdirSync(join(home, '.claude', 'chat'), { recursive: true })
    mkdirSync(join(home, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(home, '.claude', 'agents', 'be-dev.md'), BRIEF_TEXT)
    rosterPath = join(home, '.claude', 'chat', 'roster.json')
    writeFileSync(rosterPath, `${JSON.stringify(ROSTER)}\n`)
    log = vi.fn<(line: string) => void>()
    const projectGroups = new RuntimeProjectGroupController({
      getStore: () => store,
      resolveRepo: vi.fn(),
      notifyReposChanged: vi.fn(),
      resolveFolderConnectionId: () => null,
      teardownFolderWorkspacePtys: vi.fn(async () => undefined),
      acquireFileWatcherRemoval: vi.fn(async () => ({ finish: async () => undefined })),
      cleanupRemovedFolderWorkspaceState: vi.fn(),
      emitWorktreeLifecycle: vi.fn()
    })
    bots = new BotController({
      getStore: () => store,
      notifyBotsWritten: vi.fn(),
      createFolderWorkspace: async (input) =>
        (await projectGroups.createFolderWorkspace(input)).folderWorkspace,
      deleteFolderWorkspace: async (id) => ({ deleted: store.removeFolderWorkspace(id) }),
      deleteBotAutomations: async () => {},
      botsRoot: () => botsRootFolder(),
      slackIconsRoot: () => botsRootFolder(),
      filesystem: localBotHomeFilesystem
    } satisfies BotControllerDependencies)
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
    rmSync(osHome.dir, { recursive: true, force: true })
  })

  it('makes a bot per roster worker, with its role and agent brief in SOUL.md', async () => {
    const result = await seed()

    expect(bots.list().map((bot) => bot.name)).toEqual(['smith', 'weaver', 'mason'])
    expect(result).toEqual({ created: ['smith', 'weaver', 'mason'], skipped: [] })
    for (const bot of bots.list()) {
      expect(existsSync(join(botsRootFolder(), bot.folder, 'MEMORY.md'))).toBe(true)
      expect(parseBotAvatar(bot.avatar)?.kind).toBe('mascot')
    }
    expect(soulOf('smith')).toContain('BE Developer — API, DB')
    expect(soulOf('smith')).toContain(
      'Agent brief .claude/agents/be-dev.md: Backend dev agent cho boilerplate — mọi việc trong services/.'
    )
    expect(soulOf('weaver')).toContain('FE Developer — UI')
    expect(soulOf('weaver')).not.toContain('Does:')
    expect(soulOf('mason')).toContain('QA / Tests')
    expect(log).toHaveBeenCalledTimes(3)
  })

  it('leaves the bot that already holds a worker’s name, in any case, untouched', async () => {
    const existing: Bot = await bots.create({
      name: 'Smith',
      avatar: 'B1',
      seed: { purpose: 'Doanh nghiệp cũ của owner.' }
    })
    const before = bots.list().find((bot) => bot.id === existing.id)
    const soulBefore = soulOf('smith')

    const result = await seed()

    expect(result).toEqual({ created: ['weaver', 'mason'], skipped: ['smith'] })
    const after = bots.list().find((bot) => bot.id === existing.id)
    expect(after).toEqual(before)
    expect(soulOf('smith')).toBe(soulBefore)
    expect(
      bots
        .list()
        .map((bot) => bot.name)
        .sort()
    ).toEqual(['Smith', 'mason', 'weaver'])
  })

  it('seeds nothing while bots are turned off', async () => {
    store.updateSettings({ botsEnabled: false })
    const create = vi.spyOn(bots, 'create')

    expect(await seed()).toEqual({ created: [], skipped: [] })

    expect(create).not.toHaveBeenCalled()
    expect(bots.list()).toEqual([])
    expect(existsSync(join(osHome.dir, '.orca', 'bots'))).toBe(false)
  })

  it('seeds once: a second run adds no bot', async () => {
    await seed()
    const first = bots.list()

    expect(await seed()).toEqual({ created: [], skipped: ['smith', 'weaver', 'mason'] })
    expect(bots.list()).toEqual(first)
  })

  it('keeps seeding the other workers when one bot cannot be made', async () => {
    // A bot of another instance took the name after the roster was read.
    const create = vi.spyOn(bots, 'create')
    create.mockImplementationOnce(async () => {
      throw new Error('bot_name_taken')
    })

    expect(await seed()).toEqual({ created: ['weaver', 'mason'], skipped: [] })
    expect(bots.list().map((bot) => bot.name)).toEqual(['weaver', 'mason'])
  })

  it('opens a Chat session for each bot the seed makes', async () => {
    const chats: string[] = []
    const result = await ensureWorkerBots({
      bots,
      rosterPath,
      home,
      log,
      ensureChat: async (botId) => {
        chats.push(botId)
      }
    })

    const byName = new Map(bots.list().map((bot) => [bot.name, bot.id]))
    expect(chats).toEqual([byName.get('smith'), byName.get('weaver'), byName.get('mason')])
    expect(result.created).toEqual(['smith', 'weaver', 'mason'])
  })

  it('does not reopen the Chat of a bot that already holds one', async () => {
    const existing: Bot = await bots.create({ name: 'Smith', avatar: 'B1', seed: { purpose: 'x' } })
    await bots.setChatSession(existing.id, 'sess-existing')
    const chats: string[] = []
    const ensureChat = vi.fn(async (botId: string) => {
      chats.push(botId)
    })

    await ensureWorkerBots({ bots, rosterPath, home, log, ensureChat })

    expect(chats).not.toContain(existing.id)
    const byName = new Map(bots.list().map((bot) => [bot.name, bot.id]))
    expect(chats).toEqual([byName.get('weaver'), byName.get('mason')])
  })

  it('keeps seeding and warns when opening a Chat fails', async () => {
    const ensureChat = vi.fn(async (botId: string) => {
      if (botId === bots.list().find((bot) => bot.name === 'smith')?.id) {
        throw new Error('chat_refused')
      }
    })

    const result = await ensureWorkerBots({ bots, rosterPath, home, log, ensureChat })

    expect(result.created).toEqual(['smith', 'weaver', 'mason'])
    expect(log).toHaveBeenCalledWith('[worker-bots] smith: could not open chat — chat_refused')
    expect(bots.list().map((bot) => bot.name)).toEqual(['smith', 'weaver', 'mason'])
  })

  it('seeds nothing, without throwing, while the roster mirror is missing or unreadable', async () => {
    for (const content of [null, '{ not json']) {
      if (content === null) {
        rmSync(rosterPath)
      } else {
        writeFileSync(rosterPath, content)
      }
      expect(await seed()).toEqual({ created: [], skipped: [] })
    }
    expect(bots.list()).toEqual([])
  })

  it('links the role’s skills into the bot home and reports the ones it cannot find', async () => {
    mkdirSync(join(home, '.claude', 'skills', 'senior-backend'), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', 'senior-backend', 'SKILL.md'), '# s')
    const roster = structuredClone(ROSTER)
    roster.teamChat.agents.smith.skills = 'senior-backend, orca-linear, ../escape'
    writeFileSync(rosterPath, `${JSON.stringify(roster)}\n`)

    const result = await seed()

    expect(result.created).toEqual(['smith', 'weaver', 'mason'])
    const smith = bots.list().find((bot) => bot.name === 'smith')!
    expect(
      existsSync(join(botsRootFolder(), smith.folder, '.claude', 'skills', 'senior-backend'))
    ).toBe(true)
    // Skill chưa deploy ở ~/.claude/skills → bỏ qua có log; tên không an toàn (../) bị lọc.
    expect(
      existsSync(join(botsRootFolder(), smith.folder, '.claude', 'skills', 'orca-linear'))
    ).toBe(false)
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("[worker-bots] smith: skill 'orca-linear' has no SKILL.md")
    )
  })

  it('company skill catalog: skill bị tắt (skillCatalogAllows false) không link vào bot, có log; skill khác vẫn link', async () => {
    mkdirSync(join(home, '.claude', 'skills', 'senior-backend'), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', 'senior-backend', 'SKILL.md'), '# s')
    mkdirSync(join(home, '.claude', 'skills', 'orca-linear'), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', 'orca-linear', 'SKILL.md'), '# o')
    const roster = structuredClone(ROSTER)
    roster.teamChat.agents.smith.skills = 'senior-backend, orca-linear'
    writeFileSync(rosterPath, `${JSON.stringify(roster)}\n`)

    const result = await ensureWorkerBots({
      bots,
      rosterPath,
      home,
      log,
      skillCatalogAllows: (skill) => skill !== 'orca-linear'
    })

    expect(result.created).toEqual(['smith', 'weaver', 'mason'])
    const smith = bots.list().find((bot) => bot.name === 'smith')!
    // Skill duyệt cho phép vẫn link; skill catalog tắt không link + log blocked.
    expect(
      existsSync(join(botsRootFolder(), smith.folder, '.claude', 'skills', 'senior-backend'))
    ).toBe(true)
    expect(
      existsSync(join(botsRootFolder(), smith.folder, '.claude', 'skills', 'orca-linear'))
    ).toBe(false)
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('skills blocked by company skill catalog — orca-linear')
    )
  })

  it('refreshes an existing bot’s skill links and SOUL Does line from the mirror on a later run', async () => {
    mkdirSync(join(home, '.claude', 'skills', 'senior-backend'), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', 'senior-backend', 'SKILL.md'), '# s')
    const roster = structuredClone(ROSTER)
    roster.teamChat.agents.smith.skills = 'senior-backend'
    writeFileSync(rosterPath, `${JSON.stringify(roster)}\n`)
    await seed()
    const smith = bots.list().find((bot) => bot.name === 'smith')!
    const skillsDir = join(botsRootFolder(), smith.folder, '.claude', 'skills')

    // Brief đổi mô tả, role thêm 1 skill → bot đã tồn tại vẫn cập nhật theo.
    const BRIEF_V2 = BRIEF_TEXT.replace(
      'Backend dev agent cho boilerplate — mọi việc trong services/.',
      'Backend dev agent v2 — services/ và auth-svc.'
    )
    writeFileSync(join(home, '.claude', 'agents', 'be-dev.md'), BRIEF_V2)
    mkdirSync(join(home, '.claude', 'skills', 'constitution-check'), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', 'constitution-check', 'SKILL.md'), '# c')
    roster.teamChat.agents.smith.skills = 'senior-backend, constitution-check'
    writeFileSync(rosterPath, `${JSON.stringify(roster)}\n`)
    const result = await seed()

    expect(result).toEqual({ created: [], skipped: ['smith', 'weaver', 'mason'] })
    expect(soulOf('smith')).toContain('Backend dev agent v2 — services/ và auth-svc.')
    expect(existsSync(join(skillsDir, 'constitution-check'))).toBe(true)
    expect(existsSync(join(skillsDir, 'senior-backend'))).toBe(true)
  })
})
