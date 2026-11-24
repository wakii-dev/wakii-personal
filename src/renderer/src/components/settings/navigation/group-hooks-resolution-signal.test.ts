import { describe, expect, it } from 'vitest'
import type { ProjectGroup } from '../../../../../shared/project/groups/project-group-types'
import { groupHooksResolutionSignal } from './group-hooks-resolution-signal'

function group(partial: Partial<ProjectGroup>): ProjectGroup {
  return {
    id: 'g1',
    name: 'g1',
    parentPath: null,
    parentGroupId: null,
    createdFrom: 'manual',
    tabOrder: 0,
    isCollapsed: false,
    color: null,
    createdAt: 0,
    updatedAt: 0,
    ...partial
  }
}

describe('groupHooksResolutionSignal', () => {
  it('không đổi khi group settings giữ nguyên', () => {
    const groups = [group({ id: 'a' }), group({ id: 'b' })]
    expect(groupHooksResolutionSignal(groups)).toBe(groupHooksResolutionSignal([...groups]))
  })

  it('đổi khi hookSettings của group đổi', () => {
    const before = groupHooksResolutionSignal([
      group({ id: 'a', hookSettings: { mode: 'override', scripts: { setup: '', archive: '' } } })
    ])
    const after = groupHooksResolutionSignal([
      group({
        id: 'a',
        hookSettings: { mode: 'override', scripts: { setup: 'new', archive: '' } }
      })
    ])
    expect(before).not.toBe(after)
  })

  it('đổi khi group có settings mới/no mới dù tên giữ nguyên', () => {
    const none = groupHooksResolutionSignal([group({ id: 'a' })])
    const some = groupHooksResolutionSignal([
      group({ id: 'a', hookSettings: { mode: 'auto', scripts: { setup: '', archive: '' } } })
    ])
    expect(none).not.toBe(some)
  })
})
