// 'Tạo room team-chat' từ context menu worktree — pre-check + handler IPC.
// Tách khỏi use-worktree-context-menu-commands.ts (max-lines 300), như parity-handlers.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { Worktree } from '../../../../../../shared/worktree/types'

type TeamRoomEntry = { id: string; worktree: string }

function teamRoomEntry(value: unknown): TeamRoomEntry | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  if (!('id' in value) || !('worktree' in value)) {
    return null
  }
  const { id, worktree } = value
  if (typeof id !== 'string' || typeof worktree !== 'string') {
    return null
  }
  return { id, worktree: worktree.replace(/\\/g, '/') }
}

/** Pre-check room team-chat đã bind worktree + lệnh tạo room — IPC app DB (không qua plugin). */
export function useWorktreeTeamRoom(args: {
  worktree: Worktree
  menuOpen: boolean
  setMenuOpenState: (open: boolean) => void
}): { existingTeamRoom: string | null; handleCreateTeamRoom: () => void } {
  const [existingTeamRoom, setExistingTeamRoom] = useState<string | null>(null)
  useEffect(() => {
    if (!args.menuOpen) {
      return
    }
    let cancelled = false
    const path = args.worktree.path.replace(/\\/g, '/')
    void window.api.teamChat
      .listRoomsByWorktree({ worktree: path })
      .then((result) => {
        if (cancelled || !result?.ok || !Array.isArray(result.rooms)) {
          return
        }
        const hit = result.rooms
          .map((room) => teamRoomEntry(room))
          .find((room) => room !== null && room.worktree === path)
        setExistingTeamRoom(hit ? hit.id : null)
      })
      .catch(() => {
        // IPC lỗi — coi như chưa có room, item vẫn hiện.
        if (!cancelled) {
          setExistingTeamRoom(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [args.menuOpen, args.worktree.path])
  const handleCreateTeamRoom = useCallback(() => {
    args.setMenuOpenState(false)
    const path = args.worktree.path.replace(/\\/g, '/')
    void window.api.teamChat
      .createRoom({ worktree: path, linearIssue: args.worktree.linkedLinearIssue ?? undefined })
      .then((result) => {
        if (result?.ok) {
          setExistingTeamRoom(result.room)
          toast.success(
            translate('auto.components.sidebar.WorktreeContextMenu.createRoom', 'Create Team Room'),
            { description: `#${result.room}${result.existed ? ' (room đã có sẵn)' : ''}` }
          )
          return
        }
        toast.error(
          translate('auto.components.sidebar.WorktreeContextMenu.createRoom', 'Create Team Room'),
          { description: 'Thiếu worktree' }
        )
      })
      .catch((error: unknown) => {
        toast.error(
          translate('auto.components.sidebar.WorktreeContextMenu.createRoom', 'Create Team Room'),
          { description: error instanceof Error ? error.message : String(error) }
        )
      })
  }, [args])
  return { existingTeamRoom, handleCreateTeamRoom }
}
