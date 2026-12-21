// @vitest-environment happy-dom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { WorktreeTeamRoomMenuItem } from './WorktreeTeamRoomMenuItem'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderMenuItem(
  api: { listRoomsByWorktree: ReturnType<typeof vi.fn>; createRoom: ReturnType<typeof vi.fn> },
  worktreePath = '/work/wakii-dev'
) {
  return render(
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger>
        <button type="button">open</button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <WorktreeTeamRoomMenuItem worktreePath={worktreePath} api={api as never} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

describe('WorktreeTeamRoomMenuItem — worktree item KHÔNG group (GH#234 parity)', () => {
  it('chưa có room: item Create gọi createRoom({worktree}) không groupId, xongflip sang Open', async () => {
    const user = userEvent.setup()
    const listRoomsByWorktree = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, rooms: [] })
      .mockResolvedValue({ ok: true, rooms: [{ id: 'wakii-dev', worktree: '/work/wakii-dev' }] })
    const createRoom = vi.fn().mockResolvedValue({ ok: true, room: 'wakii-dev', existed: false })
    renderMenuItem({ listRoomsByWorktree, createRoom })
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Create Team Room' })).toBeDefined()
    )
    await user.click(screen.getByRole('menuitem', { name: 'Create Team Room' }))
    expect(createRoom).toHaveBeenCalledWith({ worktree: '/work/wakii-dev' })
    // Radix đóng menu sau select — lần mở menu kế, pre-check thấy room → item Open.
    cleanup()
    renderMenuItem({ listRoomsByWorktree, createRoom })
    expect(await screen.findByRole('menuitem', { name: /Open Team Room/ })).toBeDefined()
  })

  it('room đã bind worktree: item Open (disabled, hiện #id), không gọi createRoom', async () => {
    const listRoomsByWorktree = vi.fn().mockResolvedValue({
      ok: true,
      rooms: [{ id: 'wakii-dev', worktree: '/work/wakii-dev' }]
    })
    const createRoom = vi.fn()
    renderMenuItem({ listRoomsByWorktree, createRoom })
    const item = await screen.findByRole('menuitem', { name: /Open Team Room/ })
    expect(item.getAttribute('data-disabled')).not.toBeNull()
    expect(createRoom).not.toHaveBeenCalled()
  })
})
