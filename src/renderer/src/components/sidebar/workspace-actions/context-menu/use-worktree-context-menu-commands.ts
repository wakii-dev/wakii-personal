import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { useAppStore } from '@/store'
import type { Repo } from '../../../../../../shared/repo-types'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../../../../shared/execution-host'
import { getRepoWorkspaceCreationTargetHint } from '@/lib/project-host-workspace-target'
import { resolveReviewRepository } from '@/lib/review-owner'
import type { WorkspaceStatusDefinition, Worktree } from '../../../../../../shared/worktree/types'
import {
  createWorktreeContextMenuDeleteIntent,
  deferWorktreeContextMenuDeleteIntent
} from './worktree-context-menu-delete-intent'
import { runSleepWorktrees } from '../sleep/sleep-worktree-flow'
import { collectTwinHostsAlsoSlept } from '../sleep/sleep-twin-confirmation'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { resolveWorktreeDisplayName } from '@/lib/worktree-default-display-name'
import { formatClipboardFilePath } from '@/lib/clipboard/clipboard-file-path'
import { getWorktreeRowLocalPathOpenOwner } from '@/lib/workspace/ownership/worktree-row-open-in-owner'
import { VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT } from '@/hooks/useVirtualizedScrollAnchor'
import {
  canCreateChildWorktree,
  planWorkspaceStatusAssignment,
  preserveDeleteSiblingPosition
} from './worktree-context-menu-policy'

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

function resolveChildWorktreeRepository(repos: readonly Repo[], worktree: Worktree): Repo | null {
  return resolveReviewRepository(repos, {
    ...worktree,
    // Unstamped clicked rows are local, regardless of the active workspace's owner.
    hostId:
      worktree.hostId ??
      (worktree.runtimeOwnerEnvironmentId?.trim() ? undefined : LOCAL_EXECUTION_HOST_ID)
  })
}

export function useWorktreeContextMenuCommands(args: {
  activeContextWorktrees: readonly Worktree[]
  batchDeleteWorktrees: readonly Worktree[]
  createGroupDialogActiveRef: React.MutableRefObject<boolean>
  createProjectGroup: ReturnType<typeof useAppStore.getState>['createProjectGroup']
  folderWorkspaceId: string | null
  menuOpen: boolean
  getState: () => ReturnType<typeof useAppStore.getState>
  isMultiContext: boolean
  moveProjectToGroup: ReturnType<typeof useAppStore.getState>['moveProjectToGroup']
  onAssignWorkspaceStatus?: (worktreeIds: readonly string[], status: string) => void
  openModal: ReturnType<typeof useAppStore.getState>['openModal']
  repo: Repo | null | undefined
  scopeRef: React.RefObject<HTMLDivElement | null>
  setCreateGroupDialogOpen: (open: boolean) => void
  setMenuOpenState: (open: boolean) => void
  setWorkspaceUnreadByUser: ReturnType<typeof useAppStore.getState>['setWorkspaceUnreadByUser']
  setWorktreesPinnedAndReveal: ReturnType<
    typeof useAppStore.getState
  >['setWorktreesPinnedAndReveal']
  sleepableWorktrees: readonly Worktree[]
  subtreeSleepableWorktrees: readonly Worktree[]
  updateWorktreeMeta: ReturnType<typeof useAppStore.getState>['updateWorktreeMeta']
  validParent: Worktree | null
  worktree: Worktree
  statusesForWorktree: (worktree: Worktree) => readonly WorkspaceStatusDefinition[]
}) {
  // Pre-check room team-chat đã bind worktree này — refresh mỗi lần menu mở.
  const [existingTeamRoom, setExistingTeamRoom] = useState<string | null>(null)
  useEffect(() => {
    if (!args.menuOpen) {
      return
    }
    let cancelled = false
    void window.api.plugins
      .invokeCommand({ pluginKey: 'wakii.team-chat', commandId: 'team.rooms' })
      .then((rooms) => {
        if (cancelled || !Array.isArray(rooms)) {
          return
        }
        const path = args.worktree.path.replace(/\\/g, '/')
        const hit = rooms
          .map((room) => teamRoomEntry(room))
          .find((room) => room !== null && room.worktree === path)
        setExistingTeamRoom(hit ? hit.id : null)
      })
      .catch(() => {
        // Plugin chưa cài/bật — coi như chưa có room, item vẫn hiện.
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
    void window.api.plugins
      .invokeCommand({
        pluginKey: 'wakii.team-chat',
        commandId: 'team.createRoom',
        args: { worktree: args.worktree.path }
      })
      .catch((error: unknown) => {
        toast.error(
          translate('auto.components.sidebar.WorktreeContextMenu.createRoom', 'Create Team Room'),
          {
            description: error instanceof Error ? error.message : String(error)
          }
        )
      })
  }, [args])
  const handleCopyPath = useCallback(() => {
    const owner = getWorktreeRowLocalPathOpenOwner(
      args.getState(),
      args.worktree,
      args.repo?.connectionId
    )
    window.api.ui.writeClipboardText(formatClipboardFilePath(args.worktree.path, owner))
  }, [args])
  const handleCopyName = useCallback(() => {
    window.api.ui.writeClipboardText(resolveWorktreeDisplayName(args.worktree))
  }, [args])
  const handleToggleRead = useCallback(() => {
    args.setWorkspaceUnreadByUser(
      args.worktree.id,
      !args.worktree.isUnread,
      args.worktree.hostId ?? 'local'
    )
  }, [args])
  const handleTogglePin = useCallback(() => {
    args.setWorktreesPinnedAndReveal([args.worktree], !args.worktree.isPinned)
  }, [args])
  const handleCreateGroupFromRepo = useCallback(() => {
    if (!args.repo) {
      return
    }
    args.createGroupDialogActiveRef.current = true
    args.setCreateGroupDialogOpen(true)
  }, [args])
  const handleCreateGroupDialogOpenChange = useCallback(
    (open: boolean) => {
      args.createGroupDialogActiveRef.current = open
      args.setCreateGroupDialogOpen(open)
    },
    [args]
  )
  const handleSubmitNewProjectGroup = useCallback(
    async (name: string) => {
      if (!args.repo) {
        return
      }
      const group = await args.createProjectGroup(name, getRepoExecutionHostId(args.repo))
      if (group) {
        await args.moveProjectToGroup(args.repo, group.id)
      }
    },
    [args]
  )
  const handleMoveProjectToGroup = useCallback(
    (groupId: string) => {
      if (!args.repo || args.repo.projectGroupId === groupId) {
        return
      }
      void args.moveProjectToGroup(args.repo, groupId)
    },
    [args]
  )
  const handleRemoveProjectFromGroup = useCallback(() => {
    if (args.repo) {
      void args.moveProjectToGroup(args.repo, null)
    }
  }, [args])
  const handleAssignWorkspaceStatus = useCallback(
    (status: string) => {
      args.setMenuOpenState(false)
      const plan = planWorkspaceStatusAssignment(
        args.activeContextWorktrees,
        status,
        args.statusesForWorktree,
        Boolean(args.onAssignWorkspaceStatus)
      )
      if (plan.kind === 'board-sync') {
        args.onAssignWorkspaceStatus?.(plan.worktreeIds, status)
        return
      }
      const localWriteIds = new Set(plan.localWriteIds)
      void Promise.all(
        args.activeContextWorktrees
          .filter((worktree) => localWriteIds.has(worktree.id))
          .map((worktree) =>
            args.updateWorktreeMeta(
              worktree.id,
              { workspaceStatus: status },
              { executionHostId: worktree.hostId ?? 'local' }
            )
          )
      )
    },
    [args]
  )
  const handleRename = useCallback(() => {
    args.openModal('edit-meta', {
      worktreeId: args.worktree.id,
      repoId: args.worktree.repoId,
      executionHostId: args.worktree.hostId,
      currentDisplayName: args.worktree.displayName,
      currentIssue: args.worktree.linkedIssue,
      currentPR: args.worktree.linkedPR,
      currentComment: args.worktree.comment,
      focus: 'displayName'
    })
  }, [args])
  const handleNewChildWorktree = useCallback(() => {
    const state = args.getState()
    const repo = resolveChildWorktreeRepository(state.repos, args.worktree)
    if (!repo || !canCreateChildWorktree({ ...args, repo })) {
      return
    }
    args.setMenuOpenState(false)
    args.openModal('new-workspace-composer', {
      initialRepoId: repo.id,
      initialWorkspaceTarget: getRepoWorkspaceCreationTargetHint(repo, state.projectHostSetups),
      initialParentWorktreeId: args.worktree.id,
      telemetrySource: 'sidebar'
    })
  }, [args])
  const sleepWorktreesAfterMenuClose = useCallback(
    (worktrees: readonly Worktree[]) => {
      args.setMenuOpenState(false)
      const worktreeIds = worktrees.map((worktree) => worktree.id)
      // Why confirm: a twin's copies share one id, so this also sleeps copies the user didn't pick.
      const hostIds = collectTwinHostsAlsoSlept(args.getState(), worktrees)
      if (hostIds.length > 0) {
        args.openModal('confirm-sleep-twin', { worktreeIds, hostIds })
        return
      }
      window.setTimeout(() => void runSleepWorktrees(worktreeIds), 50)
    },
    [args]
  )
  const handleCloseTerminals = useCallback(() => {
    sleepWorktreesAfterMenuClose(args.sleepableWorktrees)
  }, [args.sleepableWorktrees, sleepWorktreesAfterMenuClose])
  const handleSleepSubtree = useCallback(() => {
    sleepWorktreesAfterMenuClose(args.subtreeSleepableWorktrees)
  }, [args.subtreeSleepableWorktrees, sleepWorktreesAfterMenuClose])
  // Suspend VM with active descendants: this workspace sleeps too, even idle, so its VM suspends
  // once every child session on it has stopped.
  const handleSleepSubtreeWithVm = useCallback(() => {
    sleepWorktreesAfterMenuClose([
      args.worktree,
      ...args.subtreeSleepableWorktrees.filter((target) => target.id !== args.worktree.id)
    ])
  }, [args.worktree, args.subtreeSleepableWorktrees, sleepWorktreesAfterMenuClose])
  const handleDelete = useCallback(() => {
    const restoreSidebarPosition = preserveDeleteSiblingPosition(args.scopeRef.current)
    args.scopeRef.current
      ?.closest('[data-worktree-sidebar]')
      ?.dispatchEvent(new Event(VIRTUALIZED_SCROLL_ANCHOR_RECORD_EVENT))
    const intent = createWorktreeContextMenuDeleteIntent({
      worktree: args.worktree,
      batchDeleteWorktrees: args.batchDeleteWorktrees,
      isMultiContext: args.isMultiContext,
      ...(args.folderWorkspaceId ? { folderWorkspaceId: args.folderWorkspaceId } : {})
    })
    deferWorktreeContextMenuDeleteIntent(intent, restoreSidebarPosition)
    args.setMenuOpenState(false)
  }, [args])
  const handleOpenParent = useCallback(() => {
    if (args.validParent) {
      // A parent on another machine shares no host with the child; open the parent's own row.
      activateAndRevealWorktree(args.validParent.id, {
        navigationIntent: 'user-open',
        executionHostId: args.validParent.hostId
      })
    }
  }, [args.validParent])
  return {
    canCreateChildWorktree: canCreateChildWorktree({
      ...args,
      repo: resolveChildWorktreeRepository(args.getState().repos, args.worktree)
    }),
    existingTeamRoom,
    handleAssignWorkspaceStatus,
    handleCloseTerminals,
    handleCopyName,
    handleCopyPath,
    handleCreateGroupDialogOpenChange,
    handleCreateGroupFromRepo,
    handleCreateTeamRoom,
    handleDelete,
    handleMoveProjectToGroup,
    handleNewChildWorktree,
    handleOpenParent,
    handleRemoveProjectFromGroup,
    handleRename,
    handleSleepSubtree,
    handleSleepSubtreeWithVm,
    handleSubmitNewProjectGroup,
    handleTogglePin,
    handleToggleRead
  }
}
