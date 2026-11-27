import { describe, expect, it } from 'vitest'
import type { ProjectGroup } from '../../../../../shared/project/groups/project-group-types'
import { projectGroupHookTrustKey } from '../../../../../shared/workspace-setup/hooks/workspace-hook-owner'
import { buildSettingsNavigationMetadata } from './useSettingsNavigationMetadata'
import { getSettingsSectionId } from '@/components/settings/navigation/settings-navigation-foundations'
import { isSettingsNavigationTarget } from '@/components/settings/navigation/settings-navigation-types'

const plainGroup: ProjectGroup = {
  id: 'group-plain',
  name: 'Plain',
  parentPath: null,
  parentGroupId: null,
  createdFrom: 'manual',
  tabOrder: 0,
  isCollapsed: false,
  color: null,
  createdAt: 0,
  updatedAt: 0
}

const folderGroup: ProjectGroup = {
  ...plainGroup,
  id: 'group-folder',
  name: 'Folder',
  parentPath: '/repos/team'
}

function expectedSectionId(group: ProjectGroup): string {
  return `group-${encodeURIComponent(projectGroupHookTrustKey(group))}`
}

describe('project group settings sections', () => {
  it('lists every group — plain and folder-backed — in the Projects nav', () => {
    const sections = buildSettingsNavigationMetadata({
      isMac: true,
      isWindows: false,
      isWebClient: false,
      repos: [],
      bots: [],
      projectGroups: [plainGroup, folderGroup]
    })
    const groupSections = sections.filter((section) => section.id.startsWith('group-'))
    expect(groupSections.map((section) => section.id)).toEqual([
      expectedSectionId(plainGroup),
      expectedSectionId(folderGroup)
    ])
    expect(groupSections.every((section) => section.group === 'repositories')).toBe(true)
  })

  it('deep-links to the group section id the renderer built', () => {
    const sectionId = expectedSectionId(folderGroup)
    expect(isSettingsNavigationTarget({ pane: 'repo', repoId: null, sectionId })).toBe(true)
    expect(getSettingsSectionId('repo', null, new Map(), sectionId)).toBe(sectionId)
    // Repo deep links keep resolving to their representative project pane.
    expect(getSettingsSectionId('repo', 'repo-1', new Map([['repo-1', 'rep']]))).toBe('repo-rep')
  })
})
