// @vitest-environment happy-dom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import { ProjectGroupHeaderMenu, ProjectGroupTeamRoomItem } from './project-group-header-actions'

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

const group: ProjectGroup = {
  id: 'group-1',
  name: 'Platform',
  parentPath: null,
  parentGroupId: null,
  createdFrom: 'manual',
  tabOrder: 0,
  isCollapsed: false,
  color: null,
  createdAt: 0,
  updatedAt: 0
}

function renderMenu(overrides: Partial<Parameters<typeof ProjectGroupHeaderMenu>[0]> = {}) {
  return render(
    <ProjectGroupHeaderMenu
      groupId={group.id}
      label={group.name}
      projectGroup={group}
      onRename={vi.fn()}
      onDelete={vi.fn()}
      {...overrides}
    />
  )
}

describe('project group header menu', () => {
  it('offers Group Settings and deep-links to the group section on click', async () => {
    const user = userEvent.setup()
    const onOpenSettings = vi.fn()
    renderMenu({ onOpenSettings })
    await user.click(screen.getByRole('button', { name: 'Group actions for Platform' }))
    const item = screen.getByRole('menuitem', { name: 'Group Settings…' })
    await user.click(item)
    expect(onOpenSettings).toHaveBeenCalledTimes(1)
  })

  it('shows no Group Settings entry when the handler is absent', async () => {
    const user = userEvent.setup()
    renderMenu({ onOpenSettings: undefined })
    await user.click(screen.getByRole('button', { name: 'Group actions for Platform' }))
    expect(screen.queryByRole('menuitem', { name: 'Group Settings…' })).toBeNull()
  })

  it('keeps menu item icons consistent at size-3.5', async () => {
    const user = userEvent.setup()
    renderMenu({ onOpenSettings: () => {} })
    await user.click(screen.getByRole('button', { name: 'Group actions for Platform' }))
    const iconOf = (name: string): string | null =>
      screen.getByRole('menuitem', { name }).querySelector('svg')?.getAttribute('class') ?? null
    expect(iconOf('Rename group')).toContain('size-3.5')
    expect(iconOf('Rename group')).toContain('lucide-pencil')
    expect(iconOf('Delete group')).toContain('size-3.5')
    expect(iconOf('Delete group')).toContain('lucide-trash-2')
    expect(iconOf('Group Settings…')).toContain('size-3.5')
    expect(iconOf('Group Settings…')).toContain('lucide-settings-2')
  })
})

describe('ProjectGroupTeamRoomItem — Create Team Room gắn group', () => {
  const apiNoRoom = {
    listRoomsByGroup: vi.fn().mockResolvedValue({ ok: true, rooms: [] }),
    createRoom: vi.fn().mockResolvedValue({ ok: true, room: 'platform' })
  }

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('chưa có room: item Create Team Room → createRoom({groupId, groupName})', async () => {
    const user = userEvent.setup()
    render(
      <DropdownMenu modal={false} open>
        <DropdownMenuContent>
          <ProjectGroupTeamRoomItem
            groupId="group-1"
            label="Platform"
            menuOpen
            teamChatApi={apiNoRoom}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    )
    const item = await screen.findByRole('menuitem', { name: 'Create Team Room' })
    await user.click(item)
    expect(apiNoRoom.createRoom).toHaveBeenCalledWith({ groupId: 'group-1', groupName: 'Platform' })
  })

  it('group đã có room: item Open Team Room (#room) disabled, không gọi createRoom', async () => {
    const user = userEvent.setup()
    const apiExisting = {
      listRoomsByGroup: vi
        .fn()
        .mockResolvedValue({ ok: true, rooms: [{ id: 'platform', worktree: '' }] }),
      createRoom: vi.fn()
    }
    render(
      <DropdownMenu modal={false} open>
        <DropdownMenuContent>
          <ProjectGroupTeamRoomItem
            groupId="group-1"
            label="Platform"
            menuOpen
            teamChatApi={apiExisting}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    )
    const item = await screen.findByRole('menuitem', { name: 'Open Team Room (#platform)' })
    expect(item).toHaveAttribute('data-disabled')
    await user.click(item)
    expect(apiExisting.createRoom).not.toHaveBeenCalled()
  })

  it('menu chưa mở (menuOpen=false): chưa check, không render item', () => {
    render(
      <DropdownMenu modal={false} open>
        <DropdownMenuContent>
          <ProjectGroupTeamRoomItem
            groupId="group-1"
            label="Platform"
            menuOpen={false}
            teamChatApi={apiNoRoom}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    )
    expect(screen.queryByRole('menuitem')).toBeNull()
    expect(apiNoRoom.listRoomsByGroup).not.toHaveBeenCalled()
  })
})
