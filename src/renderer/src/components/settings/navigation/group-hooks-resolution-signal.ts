import type { ProjectGroup } from '../../../../../shared/project/groups/project-group-types'

/**
 * Stable signature of every group's hookSettings. When it changes, settings re-resolves
 * the effective repo hooks so group edits propagate to member projects (group→project).
 */
export function groupHooksResolutionSignal(groups: readonly ProjectGroup[]): string {
  return groups
    .map((group) => `${group.id}=${JSON.stringify(group.hookSettings ?? null)}`)
    .join('|')
}
