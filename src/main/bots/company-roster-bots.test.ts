// Acceptance tests RED — Company roster → bots (task_33da03e5dc3f, slice 3):
// tuyển bot 1 LẦN ở cấp công ty từ roster store (kv team-chat DB); bot đã
// giữ tên là ADOPT — không tái tạo, botId nguyên vẹn. Assignment member→group
// chỉ đụng dữ liệu roster, không đụng botId (ghế kv bot-seat còn trỏ đúng).
// Module impl chưa tồn tại → RED "Cannot find module" là RED ĐÚNG.
import { cleanupTeamChatWorkerTestEnv } from '../team-chat/team-chat-worker-test-env'
import { withTeamDbVal } from '../team-chat/lib/team-db.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTestStores, createStore, testState } from '../persistence/persistence-test-harness'
import type { Store } from '../persistence/loading-store/store'
import { RuntimeProjectGroupController } from '../runtime/repositories/runtime-project-group-controller'
import { BotController, type BotControllerDependencies } from './bot-controller'
import { localBotHomeFilesystem } from './bot-home'
import {
  assignMemberToGroup,
  listRosterMembers,
  removeRosterMember,
  upsertRosterMember
} from '../team-chat/company-roster'
import type { CompanyRosterMember } from '../../shared/company/company-roster-types'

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

function member(name: string, overrides: Partial<CompanyRosterMember> = {}): CompanyRosterMember {
  return { id: `roster-${name}`, name, role: 'worker', skillIds: [], groupId: null, ...overrides }
}

describe('ensureRosterBots — tuyển bot 1 lần từ danh mục công ty', () => {
  let store: Store
  let bots: BotController
  let log: ReturnType<typeof vi.fn<(line: string) => void>>
  let run: () => Promise<{ created: string[]; adopted: string[] }>

  beforeEach(() => {
    // team-chat DB test dùng chung — dọn prefix roster để test isolation đúng.
    withTeamDbVal((db) => {
      db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.roster.%')
      return true
    }, false)
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-roster-bots-profile-'))
    osHome.dir = mkdtempSync(join(tmpdir(), 'orca-roster-bots-home-'))
    store = createStore()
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
      botsRoot: () => join(testState.dir, 'bots'),
      slackIconsRoot: () => join(testState.dir, 'bots'),
      filesystem: localBotHomeFilesystem
    } satisfies BotControllerDependencies)
    run = async () => {
      const mod = await import('./company-roster-bots')
      return mod.ensureRosterBots({ bots, log })
    }
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
    rmSync(osHome.dir, { recursive: true, force: true })
  })

  it('tuyển lần đầu: mỗi member có 1 bot cùng tên; gọi lần 2: ADOPT — không tái tạo, botId nguyên', async () => {
    upsertRosterMember(member('scout'))
    const first = await run()
    expect(first.created).toEqual(['scout'])
    const botId = bots.list().find((bot) => bot.name === 'scout')?.id
    expect(botId).toBeTruthy()

    const second = await run()
    expect(second.created).toEqual([])
    expect(second.adopted).toEqual(['scout'])
    expect(bots.list().filter((bot) => bot.name === 'scout')).toHaveLength(1)
    expect(bots.list().find((bot) => bot.name === 'scout')?.id).toBe(botId)
  })

  it('điều động member sang phòng khác: ensureRosterBots lần kế vẫn adopt — không bot mới, botId giữ nguyên', async () => {
    upsertRosterMember(member('mason'))
    await run()
    const botId = bots.list().find((bot) => bot.name === 'mason')?.id

    expect(assignMemberToGroup(`roster-mason`, 'group-orca')).toBe(true)
    const next = await run()
    expect(next.created).toEqual([])
    expect(next.adopted).toEqual(['mason'])
    expect(bots.list()).toHaveLength(1)
    expect(bots.list()[0]?.id).toBe(botId)
  })

  it('bots tắt (enabled false): tuyển không tạo bot nào, không nổ', async () => {
    upsertRosterMember(member('warden'))
    vi.spyOn(bots, 'enabled').mockReturnValue(false)
    const result = await run()
    expect(result.created).toEqual([])
    expect(result.adopted).toEqual([])
    expect(bots.list()).toEqual([])
  })

  it('roster rỗng: không tạo bot nào', async () => {
    expect(listRosterMembers()).toEqual([])
    const result = await run()
    expect(result.created).toEqual([])
    expect(result.adopted).toEqual([])
    expect(bots.list()).toEqual([])
  })

  it('xuất viện: member remove thì bot không còn được adopt — bot cũ do owner quản, không tự xoá', async () => {
    upsertRosterMember(member('temp'))
    await run()
    expect(bots.list()).toHaveLength(1)
    removeRosterMember('roster-temp')
    const next = await run()
    expect(next.created).toEqual([])
    expect(next.adopted).toEqual([])
    expect(bots.list()).toHaveLength(1)
  })
})

describe('importExistingBotsIntoRoster — nhập kho bot cũ vào pool (task bug search pool rỗng)', () => {
  let store: Store
  let bots: BotController
  let run: () => Promise<{ created: string[]; adopted: string[] }>
  let importRun: () => Promise<{ imported: string[]; existing: string[] }>

  beforeEach(() => {
    withTeamDbVal((db) => {
      db.prepare('DELETE FROM kv WHERE key LIKE ?').run('company.roster.%')
      return true
    }, false)
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-roster-import-profile-'))
    osHome.dir = mkdtempSync(join(tmpdir(), 'orca-roster-import-home-'))
    store = createStore()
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
      botsRoot: () => join(testState.dir, 'bots'),
      slackIconsRoot: () => join(testState.dir, 'bots'),
      filesystem: localBotHomeFilesystem
    } satisfies BotControllerDependencies)
    run = async () => {
      const mod = await import('./company-roster-bots')
      return mod.ensureRosterBots({ bots, log: () => {} })
    }
    importRun = async () => {
      const mod = await import('./company-roster-bots')
      return mod.importExistingBotsIntoRoster(bots)
    }
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
    rmSync(osHome.dir, { recursive: true, force: true })
  })

  it('bot cũ không có member: nhập vào pool với groupId null, bot giữ nguyên không tái tạo', async () => {
    // Bot "cơ chế cũ": tạo qua roster rồi xoá member — bot tồn tại, roster không.
    upsertRosterMember(member('warden'))
    await run()
    removeRosterMember('roster-warden')
    const botId = bots.list().find((bot) => bot.name === 'warden')?.id
    expect(botId).toBeTruthy()

    const result = await importRun()
    expect(result.imported).toEqual(['warden'])
    const imported = listRosterMembers()
    expect(imported).toHaveLength(1)
    expect(imported[0]?.name).toBe('warden')
    expect(imported[0]?.groupId).toBeNull()
    expect(bots.list()).toHaveLength(1)
    expect(bots.list()[0]?.id).toBe(botId)
  })

  it('idempotent: chạy 2 lần không nhân bản member lẫn bot', async () => {
    upsertRosterMember(member('scout'))
    await run()
    removeRosterMember('roster-scout')

    await importRun()
    const first = await importRun()
    expect(first.imported).toEqual([])
    expect(first.existing).toEqual(['scout'])
    expect(listRosterMembers()).toHaveLength(1)
    expect(bots.list()).toHaveLength(1)
  })

  it('member cùng tên đã có trong roster: bỏ qua — không đụng member/assignment hiện có', async () => {
    upsertRosterMember(member('mason', { groupId: 'group-orca' }))
    await run()

    const result = await importRun()
    expect(result.imported).toEqual([])
    expect(result.existing).toEqual(['mason'])
    expect(listRosterMembers()).toHaveLength(1)
    expect(listRosterMembers()[0]?.groupId).toBe('group-orca')
  })
})

afterEach(() => {
  cleanupTeamChatWorkerTestEnv()
})
