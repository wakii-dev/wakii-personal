/* oxlint-disable react-hooks/exhaustive-deps -- pre-existing dependency lists at wakii-dev tip; refactors are out of rot-fix scope */
// 'Tạo room team-chat' từ context menu worktree ITEM — parity project-group-header-actions:
// pre-check room đã bind worktree qua IPC app DB; có sẵn → item Open (disabled, hiện id);
// chưa có → item Create gọi createRoom({worktree}). Không phụ thuộc group.
import { useEffect, useState } from 'react'
import { MessagesSquare } from 'lucide-react'
import { toast } from 'sonner'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { TeamChatCreateRoomArgs } from '../../../../../../preload/api/team-chat-api'

export function WorktreeTeamRoomMenuItem({
  worktreePath,
  api = window.api.teamChat
}: {
  worktreePath: string
  /** Inject cho test — mặc định window.api.teamChat. */
  api?: Pick<typeof window.api.teamChat, 'listRoomsByWorktree' | 'createRoom'>
}) {
  const t = useTranslate()
  const path = worktreePath.replace(/\\/g, '/')
  // undefined: pre-check chưa xong (menu vừa mở); null: chưa có room; string: id room có sẵn.
  const [existingRoom, setExistingRoom] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let cancelled = false
    void api
      .listRoomsByWorktree({ worktree: path })
      .then((result) => {
        if (cancelled || !result?.ok || !Array.isArray(result.rooms)) {
          return
        }
        const hit = result.rooms
          .map((room) =>
            typeof room === 'object' && room !== null && 'id' in room && 'worktree' in room
              ? { id: String(room.id), worktree: String(room.worktree).replace(/\\/g, '/') }
              : null
          )
          .find((room) => room !== null && room.worktree === path)
        setExistingRoom(hit ? hit.id : null)
      })
      .catch(() => {
        if (!cancelled) {
          setExistingRoom(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [path])
  if (existingRoom === undefined) {
    return null
  }
  if (existingRoom !== null) {
    return (
      <DropdownMenuItem disabled data-team-room-open-item="">
        <MessagesSquare className="size-3.5" />
        {t('auto.components.sidebar.WorktreeList.openTeamRoom', 'Open Team Room')} (#{existingRoom})
      </DropdownMenuItem>
    )
  }
  const create = (): void => {
    const args: TeamChatCreateRoomArgs = { worktree: path }
    void api
      .createRoom(args)
      .then((result) => {
        if (result?.ok) {
          setExistingRoom(result.room)
          toast.success(
            t('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room'),
            { description: `#${result.room}${result.existed ? ' (room đã có sẵn)' : ''}` }
          )
          return
        }
        toast.error(t('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room'), {
          description: 'Thiếu worktree'
        })
      })
      .catch((error: unknown) => {
        toast.error(t('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room'), {
          description: error instanceof Error ? error.message : String(error)
        })
      })
  }
  return (
    <DropdownMenuItem onSelect={create} data-team-room-create-item="">
      <MessagesSquare className="size-3.5" />
      {t('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room')}
    </DropdownMenuItem>
  )
}
