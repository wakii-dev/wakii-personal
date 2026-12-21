import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { openNewWorkspaceFromShortcut } from '@/hooks/app-commands/new-workspace-command'
import { toggleAgentDashboardFromShortcut } from '@/hooks/app-commands/agent-dashboard-command'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import { TOGGLE_QUICK_COMMANDS_MENU_EVENT } from '@/lib/terminal/quick-commands/quick-commands-menu-events'
import {
  ensureClientCreationActionAllowed,
  showClientCreationActionError
} from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import { useAppStore } from '@/store'
import { toggleCommandPaletteModal } from '@/store/slices/ui/ui-slice-command-palette-actions'
import type { AppShortcutActions } from '@/lib/app-commands/app-command-handlers'
import type { KeybindingActionId, KeybindingContext } from '../../../shared/keybindings/types'

export type PaletteCommandClaim = (actionId: KeybindingActionId, run: () => void) => boolean

// Why: palette invocations share the ⌘J composition — an active group is resolved the same way handleNewTab does.
function resolveActiveGroupIdForWorktree(worktreeId: string): string | null {
  const store = useAppStore.getState()
  return (
    store.activeGroupIdByWorktree[worktreeId] ?? store.groupsByWorktree[worktreeId]?.[0]?.id ?? null
  )
}

/**
 * Palette-runnable core actions: dispatchable both from the ⌘⇧P palette (no key event →
 * claim only runs) and from key chords routed through the handler map. Each returns
 * whether it claimed the action so unmet preconditions surface as "unavailable" instead
 * of silently doing nothing.
 */
export function createPaletteCommandHandlerEntries(args: {
  claim: PaletteCommandClaim
  canRevealRightSidebar: boolean
  keybindingContext: KeybindingContext
  actions: AppShortcutActions
}): [KeybindingActionId, () => boolean][] {
  const { actions, canRevealRightSidebar, claim, keybindingContext } = args
  return [
    [
      'app.commandPalette',
      () => claim('app.commandPalette', () => toggleCommandPaletteModal(useAppStore.getState()))
    ],
    [
      'worktree.quickOpen',
      () => {
        const store = useAppStore.getState()
        if (store.activeView !== 'terminal' || store.activeWorktreeId === null) {
          return false
        }
        return claim('worktree.quickOpen', () => store.openModal('quick-open'))
      }
    ],
    [
      'worktree.palette',
      () =>
        claim('worktree.palette', () => {
          const store = useAppStore.getState()
          if (store.activeModal === 'worktree-palette') {
            store.closeModal()
            return
          }
          store.openModal('worktree-palette')
        })
    ],
    ['app.settings', () => claim('app.settings', () => useAppStore.getState().openSettingsPage())],
    [
      'workspace.create',
      () => claim('workspace.create', () => openNewWorkspaceFromShortcut(useAppStore.getState()))
    ],
    [
      'tab.newTerminal',
      () => {
        const store = useAppStore.getState()
        if (!store.activeWorktreeId) {
          return false
        }
        const groupId = resolveActiveGroupIdForWorktree(store.activeWorktreeId)
        if (!groupId) {
          return false
        }
        return claim('tab.newTerminal', () => {
          void store.openNewTerminalTabInActiveWorkspace(groupId)
        })
      }
    ],
    [
      'tab.newBrowser',
      () => {
        const store = useAppStore.getState()
        const worktreeId = store.activeWorktreeId
        if (!worktreeId) {
          return false
        }
        if (!ensureClientCreationActionAllowed(worktreeId, 'managed-browser')) {
          return false
        }
        const groupId = resolveActiveGroupIdForWorktree(worktreeId)
        if (!groupId) {
          return false
        }
        return claim('tab.newBrowser', () => {
          store.openNewBrowserTabInActiveWorkspace(groupId).catch(showClientCreationActionError)
        })
      }
    ],
    [
      'tab.newMarkdown',
      () => {
        const store = useAppStore.getState()
        if (!store.activeWorktreeId) {
          return false
        }
        const groupId = resolveActiveGroupIdForWorktree(store.activeWorktreeId)
        if (!groupId) {
          return false
        }
        return claim('tab.newMarkdown', () => {
          store.openNewMarkdownInActiveWorkspace(groupId).catch((error: unknown) => {
            toast.error(
              error instanceof Error
                ? error.message
                : translate(
                    'auto.components.Terminal.f0600556b3',
                    'Failed to create untitled markdown file.'
                  )
            )
          })
        })
      }
    ],
    [
      'tab.reopenClosed',
      () => {
        const store = useAppStore.getState()
        const worktreeId = store.activeWorktreeId
        if (!worktreeId) {
          return false
        }
        return claim('tab.reopenClosed', () => {
          try {
            store.reopenClosedTab(worktreeId)
          } catch (error) {
            showClientCreationActionError(error)
          }
        })
      }
    ],
    [
      'tab.close',
      () => {
        const claimed = dispatchWorkspaceTabCommand({ type: 'close', context: keybindingContext })
        return claimed ? claim('tab.close', () => {}) : false
      }
    ],
    [
      'tab.closeAll',
      () => {
        const store = useAppStore.getState()
        if (!store.activeWorktreeId) {
          return false
        }
        return claim('tab.closeAll', () => store.closeAllFiles())
      }
    ],
    [
      'tab.previousRecent',
      () =>
        claim('tab.previousRecent', () => dispatchWorkspaceTabCommand({ type: 'previous-recent' }))
    ],
    [
      'tab.nextSameType',
      () =>
        claim('tab.nextSameType', () =>
          dispatchWorkspaceTabCommand({ type: 'switch', direction: 1, scope: 'same-type' })
        )
    ],
    [
      'tab.previousSameType',
      () =>
        claim('tab.previousSameType', () =>
          dispatchWorkspaceTabCommand({ type: 'switch', direction: -1, scope: 'same-type' })
        )
    ],
    [
      'tab.nextAllTypes',
      () =>
        claim('tab.nextAllTypes', () =>
          dispatchWorkspaceTabCommand({ type: 'switch', direction: 1, scope: 'all-types' })
        )
    ],
    [
      'tab.previousAllTypes',
      () =>
        claim('tab.previousAllTypes', () =>
          dispatchWorkspaceTabCommand({ type: 'switch', direction: -1, scope: 'all-types' })
        )
    ],
    [
      'tab.nextTerminal',
      () =>
        claim('tab.nextTerminal', () =>
          dispatchWorkspaceTabCommand({ type: 'switch', direction: 1, scope: 'terminal' })
        )
    ],
    [
      'tab.previousTerminal',
      () =>
        claim('tab.previousTerminal', () =>
          dispatchWorkspaceTabCommand({ type: 'switch', direction: -1, scope: 'terminal' })
        )
    ],
    [
      'tab.openQuickCommandsMenu',
      () =>
        claim('tab.openQuickCommandsMenu', () => {
          window.dispatchEvent(new CustomEvent(TOGGLE_QUICK_COMMANDS_MENU_EVENT))
        })
    ],
    [
      'dashboard.toggle',
      () =>
        claim('dashboard.toggle', () => {
          toggleAgentDashboardFromShortcut(useAppStore.getState(), () => {
            void window.api.dashboard.openPopout()
          })
        })
    ],
    [
      'sourceControl.sendReviewNotes',
      () => {
        if (!canRevealRightSidebar) {
          return false
        }
        return claim('sourceControl.sendReviewNotes', () => {
          actions.openDiffNotesSendMenuForActiveWorktree()
        })
      }
    ]
  ]
}
