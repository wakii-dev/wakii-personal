import React, { useCallback, useEffect, useState } from 'react'
import { Ellipsis, MessagesSquare, Pencil, Plus, RefreshCw, Settings2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/class-names'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { useTranslate } from '@/i18n/use-translate'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { getFolderWorkspacePathStatusDescription } from '@/lib/workspace/paths/folder-workspace-path-status'
import { projectGroupHookTrustKey } from '../../../../../../shared/workspace-setup/hooks/workspace-hook-owner'
import type { ProjectGroup } from '../../../../../../shared/project/groups/project-group-types'
import type { FolderWorkspacePathStatus } from '../../../../../../shared/folder-workspaces/folder-workspace-path-status'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { getFolderProjectGroupRefreshHandler } from './project-group-folder-refresh'
import { REPO_HEADER_ACTION_BUTTON_CLASS } from './repo-header-action-button-class'
import {
  handleRepoHeaderActionPointerDown,
  stopRepoHeaderKeyboardToggle,
  stopRepoHeaderMenuEvent
} from './header-event-guards'

/** Handler mở Settings đúng section hooks của group — tách từ SectionHeader (max-lines). */
export function openProjectGroupSettingsHandler(row: {
  projectGroup?: unknown
}): (() => void) | undefined {
  const group = row.projectGroup
  if (!group || typeof group !== 'object' || !('createdFrom' in group)) {
    return undefined
  }
  const sectionId = `group-${encodeURIComponent(projectGroupHookTrustKey(group as ProjectGroup))}`
  return () => {
    const ui = useAppStore.getState()
    ui.openSettingsTarget({ pane: 'repo', repoId: null, sectionId })
    ui.openSettingsPage()
  }
}

/** Item "Create Team Room" trong menu group — room gắn groupId (mô hình công
 *  ty: phòng ban có phòng chat với bộ bot của phòng). Group đã có room → item
 *  disabled, label hiện id room có sẵn. Pre-check listRoomsByGroup khi mở menu
 *  (parity use-worktree-team-room.ts). */
type TeamRoomApi = {
  listRoomsByGroup: (args: {
    groupId: string
  }) => Promise<{ ok: boolean; rooms?: { id: string }[] }>
  createRoom: (args: { groupId: string; groupName?: string }) => Promise<{
    ok: boolean
    room?: string
  }>
}

export function ProjectGroupTeamRoomItem({
  groupId,
  label,
  menuOpen,
  /**Inject cho test — mặc định window.api.teamChat. */
  teamChatApi
}: {
  groupId: string
  label: string
  menuOpen: boolean
  teamChatApi?: TeamRoomApi
}): React.JSX.Element | null {
  const t = useTranslate()
  // undefined = chưa check; null = chưa có room; string = room id có sẵn.
  const [existingRoom, setExistingRoom] = useState<string | null | undefined>(undefined)
  const api =
    teamChatApi ?? (window as unknown as { api?: { teamChat?: TeamRoomApi } }).api?.teamChat
  useEffect(() => {
    if (!menuOpen || !api) {
      return
    }
    let cancelled = false
    void api
      .listRoomsByGroup({ groupId })
      .then((result) => {
        if (!cancelled) {
          setExistingRoom(result?.rooms?.[0]?.id ?? null)
        }
      })
      .catch(() => {
        // IPC lỗi — coi như chưa có room, item vẫn hiện.
        if (!cancelled) {
          setExistingRoom(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [api, groupId, menuOpen])
  const handleCreate = useCallback(() => {
    if (!api) {
      return
    }
    void api
      .createRoom({ groupId, groupName: label })
      .then((result) => {
        if (result?.ok && result.room) {
          setExistingRoom(result.room)
          toast.success(
            translate('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room'),
            { description: `#${result.room}` }
          )
        }
      })
      .catch((error: unknown) => {
        toast.error(
          translate('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room'),
          { description: error instanceof Error ? error.message : String(error) }
        )
      })
  }, [api, groupId, label])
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
  return (
    <DropdownMenuItem onSelect={handleCreate} data-team-room-create-item="">
      <MessagesSquare className="size-3.5" />
      {t('auto.components.sidebar.WorktreeList.createTeamRoom', 'Create Team Room')}
    </DropdownMenuItem>
  )
}

export function ProjectGroupHeaderMenu({
  groupId,
  hostId,
  label,
  projectGroup,
  onRefreshProjectGroup,
  onOpenSettings,
  onRename,
  onDelete
}: {
  groupId: string
  /** Owner host of the group row, so rename/delete route to the host that holds it. */
  hostId?: ExecutionHostId
  label: string
  projectGroup: ProjectGroup | null
  onRefreshProjectGroup?: (projectGroup: ProjectGroup) => void
  onOpenSettings?: () => void
  onRename: (groupId: string, currentName: string, hostId?: ExecutionHostId) => void
  onDelete: (groupId: string, groupName: string, hostId?: ExecutionHostId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const onRefresh = getFolderProjectGroupRefreshHandler(projectGroup, onRefreshProjectGroup)
  // Room team-chat gắn group — pre-check khi mở menu (parity use-worktree-team-room).
  const [teamRoomMenuOpen, setTeamRoomMenuOpen] = useState(false)
  return (
    <DropdownMenu modal={false} onOpenChange={setTeamRoomMenuOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className={REPO_HEADER_ACTION_BUTTON_CLASS}
          data-repo-header-action=""
          aria-label={t(
            'auto.components.sidebar.WorktreeList.79465e9034',
            'Group actions for {{value0}}',
            { value0: label }
          )}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={stopRepoHeaderKeyboardToggle}
          onPointerDown={handleRepoHeaderActionPointerDown}
        >
          <Ellipsis className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="bottom"
        sideOffset={6}
        // Why: Radix portals keep React bubbling through the project header; block menu events from arming row drag/collapse.
        onPointerDown={stopRepoHeaderMenuEvent}
        onMouseDown={stopRepoHeaderMenuEvent}
        onPointerUp={stopRepoHeaderMenuEvent}
        onMouseUp={stopRepoHeaderMenuEvent}
        onClick={stopRepoHeaderMenuEvent}
        onKeyDown={stopRepoHeaderMenuEvent}
      >
        {onRefresh ? (
          <DropdownMenuItem onSelect={onRefresh}>
            <RefreshCw className="size-3.5" />
            {t('auto.components.sidebar.WorktreeList.refreshProjectGroup', 'Refresh projects')}
          </DropdownMenuItem>
        ) : null}
        <ProjectGroupTeamRoomItem groupId={groupId} label={label} menuOpen={teamRoomMenuOpen} />
        {onOpenSettings ? (
          <DropdownMenuItem onSelect={onOpenSettings} data-project-group-settings-item="">
            <Settings2 className="size-3.5" />
            {t('auto.components.sidebar.WorktreeList.groupSettings', 'Group Settings…')}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => onRename(groupId, label, hostId)}>
          <Pencil className="size-3.5" />
          {t('auto.components.sidebar.WorktreeList.4d7b73658c', 'Rename group')}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(groupId, label, hostId)}>
          <Trash2 className="size-3.5" />
          {t('auto.components.sidebar.WorktreeList.902115cdbe', 'Delete group')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ProjectGroupCreateWorkspaceButton({
  projectGroup,
  label,
  pathStatus,
  disabled,
  onCreate
}: {
  projectGroup: ProjectGroup
  label: string
  pathStatus: FolderWorkspacePathStatus | null
  disabled: boolean
  onCreate: (projectGroup: ProjectGroup) => void
}): React.JSX.Element {
  const t = useTranslate()
  const createLabel = t(
    'auto.components.sidebar.WorktreeList.bd37a57ac8',
    'Create workspace for {{value0}}',
    { value0: label }
  )
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          data-repo-header-action=""
          className={cn(
            REPO_HEADER_ACTION_BUTTON_CLASS,
            disabled &&
              'cursor-not-allowed text-muted-foreground/60 hover:bg-transparent hover:text-muted-foreground/60'
          )}
          aria-label={createLabel}
          {...keepPaneFocusPressProps}
          aria-disabled={disabled}
          onKeyDown={stopRepoHeaderKeyboardToggle}
          onPointerDown={handleRepoHeaderActionPointerDown}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (disabled) {
              return
            }
            onCreate(projectGroup)
          }}
        >
          <Plus className="size-3" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {pathStatus?.exists === false
          ? getFolderWorkspacePathStatusDescription(pathStatus, t)
          : createLabel}
      </TooltipContent>
    </Tooltip>
  )
}
