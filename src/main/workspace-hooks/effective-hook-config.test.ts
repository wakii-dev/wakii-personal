import { describe, expect, it } from 'vitest'
import {
  getEffectiveHooksFromConfig,
  getEffectiveRepoSettings,
  getEffectiveSetupRunPolicy
} from './effective-hook-config'
import {
  projectGroupFromHookOwner,
  withGroupHookSettings
} from '../../shared/workspace-setup/hooks/workspace-hook-owner'
import type { WorkspaceHookOwner } from '../../shared/workspace-setup/hooks/workspace-hook-owner'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { OrcaHooks, RepoHookSettings } from '../../shared/workspace-setup/orca-yaml-hook-types'

function makeRepoSettings(overrides: Partial<RepoHookSettings> = {}): RepoHookSettings {
  return {
    mode: 'override',
    scripts: { setup: '', archive: '' },
    ...overrides
  }
}

function makeRepo(hookSettings?: RepoHookSettings): WorkspaceHookOwner {
  return {
    id: 'repo-1',
    path: '/tmp/repo-1',
    displayName: 'repo-1',
    kind: 'git',
    hookSettings,
    connectionId: null,
    executionHostId: undefined
  }
}

function makeGroup(hookSettings?: RepoHookSettings): ProjectGroup {
  return {
    id: 'group-1',
    name: 'group-1',
    parentPath: null,
    hookSettings,
    connectionId: null,
    parentGroupId: null,
    createdFrom: 'manual',
    tabOrder: 0,
    isCollapsed: false,
    color: null,
    createdAt: 0,
    updatedAt: 0
  }
}

describe('getEffectiveRepoSettings', () => {
  it('group settings trở thành base khi repo không set hookSettings', () => {
    const group = makeGroup(
      makeRepoSettings({ scripts: { setup: 'group-setup', archive: 'group-archive' } })
    )
    const effective = getEffectiveRepoSettings(makeRepo(), group)
    expect(effective?.scripts.setup).toBe('group-setup')
    expect(effective?.scripts.archive).toBe('group-archive')
  })

  it('không có group → trả nguyên repo settings (behavior cũ giữ nguyên)', () => {
    const repo = makeRepo(makeRepoSettings({ scripts: { setup: 'repo-setup', archive: '' } }))
    expect(getEffectiveRepoSettings(repo, null)).toBe(repo.hookSettings)
    expect(getEffectiveRepoSettings(repo, undefined)).toBe(repo.hookSettings)
  })

  it('repo override per-field: script repo đè script group, field repo bỏ trống rơi xuống group', () => {
    const group = makeGroup(
      makeRepoSettings({
        scripts: { setup: 'group-setup', archive: 'group-archive' },
        setupRunPolicy: 'skip-by-default',
        commandSourcePolicy: 'run-both'
      })
    )
    const repo = makeRepo(makeRepoSettings({ scripts: { setup: 'repo-setup', archive: '' } }))
    const effective = getEffectiveRepoSettings(repo, group)
    expect(effective?.scripts.setup).toBe('repo-setup')
    expect(effective?.scripts.archive).toBe('group-archive')
    expect(effective?.setupRunPolicy).toBe('skip-by-default')
    expect(effective?.commandSourcePolicy).toBe('run-both')
  })

  it('repo script chỉ toàn whitespace không đè group script', () => {
    const group = makeGroup(makeRepoSettings({ scripts: { setup: 'group-setup', archive: '' } }))
    const repo = makeRepo(makeRepoSettings({ scripts: { setup: '   ', archive: '' } }))
    expect(getEffectiveRepoSettings(repo, group)?.scripts.setup).toBe('group-setup')
  })

  it('repo field set rõ ràng đè group cùng field', () => {
    const group = makeGroup(
      makeRepoSettings({
        setupRunPolicy: 'ask',
        commandSourcePolicy: 'shared-only',
        scripts: { setup: 'group-setup', archive: '' }
      })
    )
    const repo = makeRepo(
      makeRepoSettings({
        setupRunPolicy: 'run-by-default',
        commandSourcePolicy: 'local-only',
        scripts: { setup: '', archive: '' }
      })
    )
    const effective = getEffectiveRepoSettings(repo, group)
    expect(effective?.setupRunPolicy).toBe('run-by-default')
    expect(effective?.commandSourcePolicy).toBe('local-only')
    expect(effective?.scripts.setup).toBe('group-setup')
  })

  it('group không có hookSettings → effective là repo settings', () => {
    const repo = makeRepo(makeRepoSettings({ scripts: { setup: 'repo-setup', archive: '' } }))
    expect(getEffectiveRepoSettings(repo, makeGroup())?.scripts.setup).toBe('repo-setup')
  })
})

describe('getEffectiveHooksFromConfig với group', () => {
  const groupHooks: OrcaHooks = { scripts: { setup: 'yaml-setup' } }

  it('shared-only: yaml thắng cả group lẫn repo script', () => {
    const group = makeGroup(makeRepoSettings({ scripts: { setup: 'group-setup', archive: '' } }))
    const repo = makeRepo()
    const effective = getEffectiveHooksFromConfig(repo, groupHooks, group)
    expect(effective?.scripts.setup).toBe('yaml-setup')
  })

  it('local-only: repo script thắng yaml, thiếu thì rơi xuống group script', () => {
    const group = makeGroup(
      makeRepoSettings({
        commandSourcePolicy: 'local-only',
        scripts: { setup: 'group-setup', archive: '' }
      })
    )
    const repoWithScript = makeRepo(
      makeRepoSettings({
        commandSourcePolicy: 'local-only',
        scripts: { setup: 'repo-setup', archive: '' }
      })
    )
    expect(getEffectiveHooksFromConfig(repoWithScript, groupHooks, group)?.scripts.setup).toBe(
      'repo-setup'
    )
    const repoWithoutScript = makeRepo(
      makeRepoSettings({ commandSourcePolicy: 'local-only', scripts: { setup: '', archive: '' } })
    )
    expect(getEffectiveHooksFromConfig(repoWithoutScript, groupHooks, group)?.scripts.setup).toBe(
      'group-setup'
    )
  })

  it('run-both: nối yaml + effective-local với repo đè group', () => {
    const group = makeGroup(
      makeRepoSettings({
        commandSourcePolicy: 'run-both',
        scripts: { setup: 'group-setup', archive: '' }
      })
    )
    const repo = makeRepo(
      makeRepoSettings({
        commandSourcePolicy: 'run-both',
        scripts: { setup: 'repo-setup', archive: '' }
      })
    )
    expect(getEffectiveHooksFromConfig(repo, groupHooks, group)?.scripts.setup).toBe(
      'yaml-setup\nrepo-setup'
    )
    const repoWithoutScript = makeRepo(
      makeRepoSettings({ commandSourcePolicy: 'run-both', scripts: { setup: '', archive: '' } })
    )
    expect(getEffectiveHooksFromConfig(repoWithoutScript, groupHooks, group)?.scripts.setup).toBe(
      'yaml-setup\ngroup-setup'
    )
  })

  it('group script fill vào khi không có yaml và repo không set — effective không null', () => {
    const group = makeGroup(makeRepoSettings({ scripts: { setup: 'group-setup', archive: '' } }))
    const repo = makeRepo()
    expect(getEffectiveHooksFromConfig(repo, null, group)?.scripts.setup).toBe('group-setup')
  })

  it('repo pin shared-only rõ ràng + yaml không có script → group script KHÔNG fill vào (opt-out)', () => {
    const group = makeGroup(
      makeRepoSettings({
        commandSourcePolicy: 'shared-only',
        scripts: { setup: 'group-setup', archive: '' }
      })
    )
    const repo = makeRepo(
      makeRepoSettings({ commandSourcePolicy: 'shared-only', scripts: { setup: '', archive: '' } })
    )
    expect(getEffectiveHooksFromConfig(repo, null, group)).toBeNull()
  })

  it('không có group lẫn repo settings mà yaml rỗng → null như cũ', () => {
    expect(getEffectiveHooksFromConfig(makeRepo(), null, null)).toBeNull()
  })
})

describe('getEffectiveSetupRunPolicy với group', () => {
  it('repo không set policy → rơi xuống group policy', () => {
    const group = makeGroup(makeRepoSettings({ setupRunPolicy: 'skip-by-default' }))
    expect(getEffectiveSetupRunPolicy(makeRepo(), group)).toBe('skip-by-default')
  })

  it('repo set policy → repo thắng group', () => {
    const group = makeGroup(makeRepoSettings({ setupRunPolicy: 'skip-by-default' }))
    const repo = makeRepo(makeRepoSettings({ setupRunPolicy: 'run-by-default' }))
    expect(getEffectiveSetupRunPolicy(repo, group)).toBe('run-by-default')
  })
})

describe('seam groupHookSettings trên owner', () => {
  it('owner mang groupHookSettings → resolver merge không cần truyền group tường minh', () => {
    const repo = makeRepo()
    repo.groupHookSettings = makeRepoSettings({
      scripts: { setup: 'group-setup', archive: '' },
      setupRunPolicy: 'skip-by-default'
    })
    expect(getEffectiveRepoSettings(repo)?.scripts.setup).toBe('group-setup')
    expect(getEffectiveSetupRunPolicy(repo)).toBe('skip-by-default')
    expect(getEffectiveHooksFromConfig(repo, null)?.scripts.setup).toBe('group-setup')
  })

  it('projectGroupFromHookOwner trả null khi owner không mang group settings', () => {
    expect(projectGroupFromHookOwner(makeRepo())).toBeNull()
  })

  it('withGroupHookSettings tra group theo projectGroupId và gắn vào repo', () => {
    const groupSettings = makeRepoSettings({ scripts: { setup: 'group-setup', archive: '' } })
    const groups: ProjectGroup[] = [makeGroup(), { ...makeGroup(groupSettings), id: 'group-9' }]
    const repo = { ...makeRepo(), projectGroupId: 'group-9' }
    const attached = withGroupHookSettings(repo, groups)
    expect(attached.groupHookSettings?.scripts.setup).toBe('group-setup')
    // Repo đã mang sẵn → không đè.
    const already = { ...repo, groupHookSettings: makeRepoSettings() }
    expect(withGroupHookSettings(already, groups).groupHookSettings).toBe(already.groupHookSettings)
    // Không có group khớp → nguyên repo.
    const orphan = { ...makeRepo(), projectGroupId: 'group-404' }
    expect(withGroupHookSettings(orphan, groups)).toBe(orphan)
  })
})
