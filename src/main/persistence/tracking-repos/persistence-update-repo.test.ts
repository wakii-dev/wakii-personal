import {
  closeTestStores,
  testState,
  createStore,
  writeDataFile,
  makeRepo,
  makeProject,
  makeProjectHostSetup
} from '../persistence-test-harness'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { rmSync, mkdtempSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { getDefaultPersistedState } from '../../../shared/constants'
import {
  commitProvenRepoKindChange,
  updateProjectHostSetupWithProvenKind
} from '../../workspaces/catalog/folder-repo-git-conversion'
import { hostWorktreeTarget } from '../../../shared/worktree/host-qualified-identity'
import { removeWorktreeMetaRow } from '../host-qualified-worktree-meta'

const { loadUserSshConfigMock, sshConfigHostsToTargetsMock } = vi.hoisted(() => ({
  loadUserSshConfigMock: vi.fn(),
  sshConfigHostsToTargetsMock: vi.fn()
}))

vi.mock('../../ssh/config/ssh-config-parser', () => ({
  loadUserSshConfig: loadUserSshConfigMock,
  sshConfigHostsToTargets: sshConfigHostsToTargetsMock
}))
const { trackMock, getCohortAtEmitMock } = vi.hoisted(() => ({
  trackMock: vi.fn(),
  getCohortAtEmitMock: vi.fn()
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => testState.dir
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (plaintext: string) => Buffer.from(`encrypted:${plaintext}`, 'utf-8'),
    decryptString: (ciphertext: Buffer) => {
      const decoded = ciphertext.toString('utf-8')
      if (!decoded.startsWith('encrypted:')) {
        throw new Error('invalid ciphertext')
      }
      return decoded.slice('encrypted:'.length)
    }
  }
}))

vi.mock('../../telemetry/client', () => ({
  track: trackMock
}))

vi.mock('../../telemetry/cohort-classifier', () => ({
  getCohortAtEmit: getCohortAtEmitMock
}))

describe('Store', () => {
  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-test-'))
    trackMock.mockReset()
    getCohortAtEmitMock.mockReset()
    getCohortAtEmitMock.mockReturnValue({ nth_repo_added: 2 })
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
  })

  it('updateRepo targets one host when repo ids collide', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ id: 'shared', path: '/local/repo' }))
    store.addRepo(
      makeRepo({
        id: 'shared',
        path: '/remote/repo',
        connectionId: 'server',
        executionHostId: 'ssh:server'
      })
    )

    const updated = store.updateRepo(
      { id: 'shared', executionHostId: 'ssh:server' },
      { displayName: 'Remote renamed' }
    )

    expect(updated?.path).toBe('/remote/repo')
    expect(store.getRepos().filter((repo) => repo.id === 'shared')).toMatchObject([
      { path: '/local/repo', displayName: 'test' },
      { path: '/remote/repo', displayName: 'Remote renamed' }
    ])
  })

  it('repo mutations preserve independent project host setup records', async () => {
    const independentProject = makeProject({
      id: 'cloud-project',
      displayName: 'Cloud Project'
    })
    const independentSetup = makeProjectHostSetup({
      id: 'cloud-project::gpu-vm',
      projectId: independentProject.id,
      hostId: 'runtime:gpu-vm',
      repoId: '',
      path: '/srv/cloud-project',
      displayName: 'GPU VM'
    })
    writeDataFile({
      ...getDefaultPersistedState(testState.dir),
      repos: [makeRepo({ id: 'r1' })],
      projects: [independentProject],
      projectHostSetups: [independentSetup]
    })
    const store = await createStore()

    store.updateRepo({ id: 'r1' }, { displayName: 'renamed' })
    store.reorderRepos(['r1'])

    expect(store.getProjects().map((project) => project.id)).toEqual(['repo:r1', 'cloud-project'])
    expect(store.getProjectHostSetups()).toEqual([
      expect.objectContaining({ id: 'r1', displayName: 'renamed' }),
      independentSetup
    ])
  })

  // Git catalogs cannot enumerate sibling folder workspaces; changing kind would strand their tabs (STA-10638).
  it('refuses a folder-to-Git type change while the project has other folder workspaces', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ id: 'r1', path: '/repo', kind: 'folder', displayName: 'Repo' }))
    const workspaceId = 'r1::/repo::workspace:11111111-1111-4111-8111-111111111111'
    store.setWorktreeMeta(hostWorktreeTarget({ id: workspaceId, hostId: 'local' }), {
      displayName: 'Second workspace'
    })

    expect(() =>
      store.updateProjectHostSetup({
        setupId: 'r1',
        updates: { kind: 'git', displayName: 'Renamed' }
      })
    ).toThrow("This folder project has 1 other workspace that a Git project can't show")
    expect(store.getRepo('r1')).toMatchObject({ kind: 'folder', displayName: 'Repo' })

    removeWorktreeMetaRow(store, workspaceId, undefined)
    expect(
      store.updateProjectHostSetup({ setupId: 'r1', updates: { kind: 'git' } })?.repo
    ).toMatchObject({ kind: 'git' })
  })

  // Git accepts subdirectories; conversion must separately prove this folder is the checkout root.
  it('proves a manual folder-to-Git change against the Git root before writing it', async () => {
    const store = await createStore()
    const root = join(testState.dir, 'project')
    mkdirSync(join(root, 'sub'), { recursive: true })
    execFileSync('git', ['init', '-q'], { cwd: root })
    store.addRepo(makeRepo({ id: 'inner', path: join(root, 'sub'), kind: 'folder' }))
    store.addRepo(makeRepo({ id: 'outer', path: root, kind: 'folder' }))
    const changeToGit = (setupId: string) =>
      updateProjectHostSetupWithProvenKind(store, (args) => store.updateProjectHostSetup(args), {
        setupId,
        updates: { kind: 'git' }
      })

    await expect(changeToGit('inner')).rejects.toThrow("isn't the top folder of a Git repository")
    expect(store.getRepo('inner')?.kind).toBe('folder')
    const converted = await changeToGit('outer')
    expect(converted?.repo).toMatchObject({
      kind: 'git',
      folderUpgradeGitRootPath: expect.any(String)
    })
  })

  it('refuses a proven conversion if the selected folder path changed before commit', async () => {
    const root = join(testState.dir, 'moved-project')
    mkdirSync(root, { recursive: true })
    execFileSync('git', ['init', '-q'], { cwd: root })
    const repo = makeRepo({ id: 'moving-folder', path: root, kind: 'folder' })
    const write = vi.fn()
    await expect(
      commitProvenRepoKindChange(
        { getRepos: () => [{ ...repo, path: join(root, 'new-path') }] },
        repo,
        write
      )
    ).rejects.toThrow('The project changed while Wakii was checking it')
    expect(write).not.toHaveBeenCalled()
  })

  it('deletes independent project host setup records without deleting the project', async () => {
    const independentProject = makeProject({
      id: 'cloud-project',
      displayName: 'Cloud Project'
    })
    const independentSetup = makeProjectHostSetup({
      id: 'cloud-project::gpu-vm',
      projectId: independentProject.id,
      hostId: 'runtime:gpu-vm',
      repoId: '',
      path: '/srv/cloud-project',
      displayName: 'GPU VM'
    })
    writeDataFile({
      ...getDefaultPersistedState(testState.dir),
      projects: [independentProject],
      projectHostSetups: [independentSetup]
    })
    const store = await createStore()

    const result = store.deleteProjectHostSetup({ setupId: independentSetup.id })

    expect(result).toEqual({ project: independentProject, setup: independentSetup })
    expect(store.getProjects()).toEqual([independentProject])
    expect(store.getProjectHostSetups()).toEqual([])
  })

  it('deletes repo-backed project host setups by removing the compatibility repo', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ id: 'r1', path: '/repo' }))
    store.setWorktreeMeta(hostWorktreeTarget({ id: 'r1::/path/wt1', hostId: 'local' }), {
      displayName: 'wt1'
    })

    const result = store.deleteProjectHostSetup({ setupId: 'r1' })

    expect(result?.project).toMatchObject({ id: 'repo:r1' })
    expect(result?.setup).toMatchObject({ id: 'r1', repoId: 'r1' })
    expect(result?.repo).toMatchObject({ id: 'r1' })
    expect(store.getRepo('r1')).toBeUndefined()
    expect(store.getProjects()).toEqual([])
    expect(store.getProjectHostSetups()).toEqual([])
    expect(store.getWorktreeMeta('r1::/path/wt1')).toBeUndefined()
  })

  it('updateRepo preserves repo-backed project host setup method', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    store.updateRepo({ id: 'r1' }, { projectHostSetupMethod: 'cloned' })

    expect(store.getRepo('r1')?.projectHostSetupMethod).toBe('cloned')
    expect(store.getProjectHostSetups()).toEqual([
      expect.objectContaining({
        id: 'r1',
        setupMethod: 'cloned'
      })
    ])
  })

  it('updateRepo drops repo icons that fail shared sanitization', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo(
      { id: 'r1' },
      {
        repoIcon: {
          type: 'image',
          source: 'upload',
          src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
        } as never
      }
    )

    expect(updated).not.toBeNull()
    expect(updated!.repoIcon).toBeUndefined()
    expect(store.getRepo('r1')!.repoIcon).toBeUndefined()
  })

  it('updateRepo normalizes custom repo badge colors before storing', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo({ id: 'r1' }, { badgeColor: ' ABCDEF ' })

    expect(updated!.badgeColor).toBe('#abcdef')
    expect(store.getRepo('r1')!.badgeColor).toBe('#abcdef')
  })

  it('updateRepo ignores invalid repo badge colors without clearing the existing color', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ badgeColor: '#123456' }))

    const updated = store.updateRepo({ id: 'r1' }, { badgeColor: 'blue' })

    expect(updated!.badgeColor).toBe('#123456')
    expect(store.getRepo('r1')!.badgeColor).toBe('#123456')
  })

  it('getRepo does not expose invalid persisted repo icons', async () => {
    const store = await createStore()
    store.addRepo(
      makeRepo({
        repoIcon: {
          type: 'image',
          source: 'upload',
          src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
        } as never
      })
    )

    expect(store.getRepo('r1')!.repoIcon).toBeUndefined()
    expect(store.getRepos()[0]!.repoIcon).toBeUndefined()
  })

  it('updateRepo normalizes and persists repo upstream metadata', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo(
      { id: 'r1' },
      {
        upstream: { owner: ' stablyai ', repo: ' orca ' }
      }
    )
    expect(updated!.upstream).toEqual({ owner: 'stablyai', repo: 'orca' })

    store.updateRepo({ id: 'r1' }, { upstream: null })
    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.upstream).toBeNull()
  })

  it('updateRepo persists the resolved no-usable-remote identity marker', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo(
      { id: 'r1' },
      {
        gitRemoteIdentity: {
          canonicalKey: 'gitlab.example.com/team/orca',
          remoteName: 'origin',
          remoteUrl: 'git@gitlab.example.com:team/orca.git'
        }
      }
    )
    expect(updated!.gitRemoteIdentity).toEqual({
      canonicalKey: 'gitlab.example.com/team/orca',
      remoteName: 'origin',
      remoteUrl: 'git@gitlab.example.com:team/orca.git'
    })

    store.updateRepo({ id: 'r1' }, { gitRemoteIdentity: null })
    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.gitRemoteIdentity).toBeNull()
  })

  it('getRepo does not expose invalid persisted repo upstream metadata', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ upstream: { owner: '', repo: 42 } as never }))

    expect(store.getRepo('r1')!.upstream).toBeUndefined()
    expect(store.getRepos()[0]!.upstream).toBeUndefined()
  })

  it('keeps the upstream host across reloads so it is never re-inferred from origin', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo(
      { id: 'r1' },
      {
        upstream: { owner: ' acme ', repo: ' widgets ', host: ' GHE.example:8443 ' }
      }
    )
    expect(updated!.upstream).toEqual({
      owner: 'acme',
      repo: 'widgets',
      host: 'GHE.example:8443'
    })

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.upstream).toEqual({
      owner: 'acme',
      repo: 'widgets',
      host: 'GHE.example:8443'
    })
  })

  it('leaves a hostless persisted upstream hostless rather than inventing one', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ upstream: { owner: 'stablyai', repo: 'orca' } }))

    expect(store.getRepo('r1')!.upstream).toEqual({ owner: 'stablyai', repo: 'orca' })
    expect(store.getRepo('r1')!.upstream).not.toHaveProperty('host')
  })

  it('drops a blank upstream host instead of persisting an empty string', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ upstream: { owner: 'acme', repo: 'widgets', host: '   ' } }))

    expect(store.getRepo('r1')!.upstream).toEqual({ owner: 'acme', repo: 'widgets' })
  })

  it('updateRepo returns null for nonexistent id', async () => {
    const store = await createStore()
    expect(store.updateRepo({ id: 'nope' }, { displayName: 'x' })).toBeNull()
  })

  it('updateRepo persists issueSourcePreference across reloads', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo({ id: 'r1' }, { issueSourcePreference: 'upstream' })
    expect(updated!.issueSourcePreference).toBe('upstream')

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.issueSourcePreference).toBe('upstream')
  })

  it('updateRepo persists and clears ghAccount bindings', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo(
      { id: 'r1' },
      {
        ghAccount: { host: ' GitHub.COM ', user: ' Alice ' }
      }
    )
    expect(updated!.ghAccount).toEqual({ host: 'github.com', user: 'Alice' })

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.ghAccount).toEqual({ host: 'github.com', user: 'Alice' })

    const cleared = reloaded.updateRepo({ id: 'r1' }, { ghAccount: null })
    expect(cleared!.ghAccount).toBeUndefined()
  })

  it('updateRepo persists fork sync mode across reloads', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    const updated = store.updateRepo({ id: 'r1' }, { forkSyncMode: 'safe-auto' })
    expect(updated!.forkSyncMode).toBe('safe-auto')

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.forkSyncMode).toBe('safe-auto')
  })

  it('updateRepo ignores invalid fork sync mode updates', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ forkSyncMode: 'ask' }))

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: feeds the sanitizer a value its type forbids, on purpose.
    const updated = store.updateRepo({ id: 'r1' }, { forkSyncMode: 'always' as never })

    expect(updated!.forkSyncMode).toBe('ask')

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.forkSyncMode).toBe('ask')
  })

  it('getRepo does not expose invalid persisted fork sync mode values', async () => {
    writeDataFile({
      ...getDefaultPersistedState(testState.dir),
      repos: [makeRepo({ forkSyncMode: 'always' as never })]
    })

    const store = await createStore()

    expect(store.getRepo('r1')!.forkSyncMode).toBeUndefined()
    expect(store.getRepos()[0]!.forkSyncMode).toBeUndefined()
  })

  it('updateRepo with issueSourcePreference=undefined clears the preference', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ issueSourcePreference: 'origin' }))
    expect(store.getRepo('r1')!.issueSourcePreference).toBe('origin')

    store.updateRepo({ id: 'r1' }, { issueSourcePreference: undefined })
    expect(store.getRepo('r1')!.issueSourcePreference).toBeUndefined()

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.issueSourcePreference).toBeUndefined()
  })

  it('updateRepo persists a rules declaration and clears it on undefined', async () => {
    const store = await createStore()
    store.addRepo(makeRepo())

    store.updateRepo({ id: 'r1' }, { rulesDeclaration: '  rules/projects/wakii-desktop.json  ' })
    expect(store.getRepo('r1')!.rulesDeclaration).toBe('rules/projects/wakii-desktop.json')

    store.updateRepo({ id: 'r1' }, { rulesDeclaration: undefined })
    expect(store.getRepo('r1')!.rulesDeclaration).toBeUndefined()

    store.flush()
    const reloaded = await createStore()
    expect(reloaded.getRepo('r1')!.rulesDeclaration).toBeUndefined()
  })

  it('updateRepo clears on blank rules declarations and drops non-string values', async () => {
    const store = await createStore()
    store.addRepo(makeRepo({ rulesDeclaration: 'rules/projects/keep.json' }))

    store.updateRepo({ id: 'r1' }, { rulesDeclaration: '   ' })
    expect(store.getRepo('r1')!.rulesDeclaration).toBeUndefined()

    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: intentionally feeds a non-string to assert the sanitizer drops it.
    store.updateRepo({ id: 'r1' }, { rulesDeclaration: 42 as never })
    expect(store.getRepo('r1')!.rulesDeclaration).toBeUndefined()
  })

  it('getRepo does not expose invalid persisted rules declarations', async () => {
    writeDataFile({
      ...getDefaultPersistedState(testState.dir),
      repos: [makeRepo({ rulesDeclaration: '   ' })]
    })

    const store = await createStore()

    expect(store.getRepo('r1')!.rulesDeclaration).toBeUndefined()
  })
})
