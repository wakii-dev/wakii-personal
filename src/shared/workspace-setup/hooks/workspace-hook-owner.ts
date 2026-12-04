import type { ProjectGroup } from '../../project/groups/project-group-types'
import type { Repo } from '../../repository/repo-types'
import type { RepoHookSettings } from '../orca-yaml-hook-types'
import {
  getRepoExecutionHostId,
  normalizeExecutionHostId
} from '../../execution-host/execution-host'

export type WorkspaceHookOwner = Pick<
  Repo,
  'id' | 'path' | 'displayName' | 'kind' | 'hookSettings' | 'connectionId' | 'executionHostId'
> & {
  /** Group settings this repo inherits (group→project resolver); attached by withGroupHookSettings. */
  groupHookSettings?: RepoHookSettings
  projectGroupId?: string | null
}

export function projectGroupHookOwner(group: ProjectGroup): WorkspaceHookOwner | null {
  return group.parentPath
    ? {
        id: projectGroupHookTrustKey(group),
        path: group.parentPath,
        displayName: group.name,
        kind: 'folder',
        hookSettings: group.hookSettings,
        connectionId: group.connectionId,
        executionHostId: getRepoExecutionHostId(group)
      }
    : null
}

/** Settings-editor owner: present for every group, not just folder-backed ones. */
export function projectGroupSettingsOwner(group: ProjectGroup): WorkspaceHookOwner {
  return {
    id: projectGroupHookTrustKey(group),
    path: group.parentPath ?? '',
    displayName: group.name,
    kind: 'folder',
    hookSettings: group.hookSettings,
    connectionId: group.connectionId,
    executionHostId: getRepoExecutionHostId(group)
  }
}

/** Effective group the owner inherits, for resolver defaults; null when absent. */
export function projectGroupFromHookOwner(
  owner: Pick<WorkspaceHookOwner, 'groupHookSettings'>
): Pick<ProjectGroup, 'hookSettings'> | null {
  return owner.groupHookSettings ? { hookSettings: owner.groupHookSettings } : null
}

/** Attach the owning group's hookSettings (looked up by projectGroupId) onto the repo owner. */
export function withGroupHookSettings<
  T extends { projectGroupId?: string | null; groupHookSettings?: RepoHookSettings }
>(repo: T, groups: readonly Pick<ProjectGroup, 'id' | 'hookSettings'>[] | undefined): T {
  if (repo.groupHookSettings || !repo.projectGroupId || !groups?.length) {
    return repo
  }
  const group = groups.find((entry) => entry.id === repo.projectGroupId)
  return group?.hookSettings ? { ...repo, groupHookSettings: group.hookSettings } : repo
}

const GROUP_HOOK_PREFIX = 'group-hooks:'

export function projectGroupHookTrustKey(
  group: Pick<ProjectGroup, 'id'> & Partial<Pick<ProjectGroup, 'executionHostId' | 'connectionId'>>
): string {
  return `${GROUP_HOOK_PREFIX}${JSON.stringify([getRepoExecutionHostId(group), group.id])}`
}

export function isProjectGroupHookTrustKey(key: string): boolean {
  return key.startsWith(GROUP_HOOK_PREFIX)
}

export function projectGroupHookTrustHost(
  key: string
): ReturnType<typeof normalizeExecutionHostId> {
  if (!isProjectGroupHookTrustKey(key)) {
    return null
  }
  try {
    const identity: unknown = JSON.parse(key.slice(GROUP_HOOK_PREFIX.length))
    return Array.isArray(identity) &&
      typeof identity[0] === 'string' &&
      typeof identity[1] === 'string'
      ? normalizeExecutionHostId(identity[0])
      : null
  } catch {
    return null
  }
}
