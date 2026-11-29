// BUG REPRO (bug-hunter, không commit): syncBotSkills xoá thư mục THẬT của owner
// đặt tại <bot-home>/.claude/skills/<skill> khi skill trùng tên role skill.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeTestStores, createStore, testState } from '../persistence/persistence-test-harness'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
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

const ROSTER = {
  members: [{ av: '🔨', nm: 'smith', ti: 'BE' }],
  teamChat: { agents: { smith: { role: 'BE Developer', skills: 'deploy-helper' } } }
}

describe('bug repro: syncBotSkills xoá dir thật của owner', () => {
  let rosterPath: string
  let home: string

  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-bugrepro-profile-'))
    osHome.dir = mkdtempSync(join(tmpdir(), 'orca-bugrepro-home-'))
    createStore()
    home = osHome.dir
    mkdirSync(join(home, '.claude', 'chat'), { recursive: true })
    rosterPath = join(home, '.claude', 'chat', 'roster.json')
    writeFileSyncSafe(rosterPath, `${JSON.stringify(ROSTER)}\n`)
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
    rmSync(osHome.dir, { recursive: true, force: true })
  })

  function writeFileSyncSafe(p: string, s: string) {
    writeFileSync(p, s)
  }

  it('owner dir trùng tên role skill bị rm -rf thay vì bỏ qua', async () => {
    // Kit skills root: dirname(dirname(rosterPath))/skills = <home>/skills
    const kitSkill = join(home, 'skills', 'deploy-helper')
    mkdirSync(kitSkill, { recursive: true })
    writeFileSync(join(kitSkill, 'SKILL.md'), '---\nname: deploy-helper\ndescription: x\n---\n')

    const bots = new BotController({
      getStore: () => createStore(),
      notifyBotsWritten: vi.fn(),
      createFolderWorkspace: async () => ({ id: 'ws-bugrepro' }) as FolderWorkspace,
      deleteFolderWorkspace: async () => ({ deleted: true }),
      deleteBotAutomations: async () => {},
      botsRoot: () => botsRootFolder(),
      slackIconsRoot: () => botsRootFolder(),
      filesystem: localBotHomeFilesystem
    } satisfies BotControllerDependencies)

    // Bot sẵn có giữ tên worker, có folder home của nó
    const created = await bots.create({ name: 'smith', seed: { purpose: 'x' } })
    const botHome = join(botsRootFolder(), created.folder)
    // Owner tự đặt skill THẬT (thư mục, không symlink) trùng tên role skill
    const ownerSkill = join(botHome, '.claude', 'skills', 'deploy-helper')
    mkdirSync(ownerSkill, { recursive: true })
    writeFileSync(join(ownerSkill, 'OWNER-NOTES.md'), 'tài liệu riêng của owner — không được xoá')
    writeFileSync(
      join(ownerSkill, 'SKILL.md'),
      '---\nname: deploy-helper\ndescription: owner own\n---\n'
    )

    const log: string[] = []
    await ensureWorkerBots({
      bots,
      rosterPath,
      home,
      log: (l) => log.push(l),
      skillCatalogAllows: () => true
    })

    const stillReal = existsSync(ownerSkill) && lstatSync(ownerSkill).isSymbolicLink() === false
    expect(stillReal, `owner dir tại ${ownerSkill} phải còn là dir thật`).toBe(true)
  })
})
