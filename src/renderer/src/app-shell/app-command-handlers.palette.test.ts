// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import type { KeybindingActionId } from '../../../shared/keybindings/types'
import {
  createAppCommandHandlers,
  type AppShortcutState
} from '@/lib/app-commands/app-command-handlers'

function minimalShortcutState(overrides: Partial<AppShortcutState> = {}): AppShortcutState {
  const store = useAppStore.getState()
  return {
    activeView: 'terminal',
    activeWorktreeId: null,
    floatingWorkspaceShortcutsActive: true,
    actions: {
      toggleSidebar: store.toggleSidebar,
      toggleRightSidebar: store.toggleRightSidebar,
      setRightSidebarOpen: store.setRightSidebarOpen,
      setRightSidebarTab: store.setRightSidebarTab,
      showRightSidebarFiles: store.showRightSidebarFiles,
      showRightSidebarSearch: store.showRightSidebarSearch,
      openDiffNotesSendMenuForActiveWorktree: store.openDiffNotesSendMenuForActiveWorktree
    },
    creationLayoutActive: false,
    floatingTerminalOpen: false,
    floatingVisibleTabCount: 0,
    keybindings: store.keybindings,
    openFloatingWorkspaceMaximized: () => {},
    pluginCommands: [],
    setFloatingTerminalOpen: () => {},
    terminalShortcutPolicy: 'orca-first',
    workspaceChromeActive: false,
    ...overrides
  }
}

describe('command palette handlers', () => {
  it('toggles the command-palette modal slot', () => {
    const handlers = createAppCommandHandlers(minimalShortcutState())
    const handler = handlers.get('app.commandPalette')
    expect(handler).toBeDefined()

    expect(handler?.()).toBe(true)
    expect(useAppStore.getState().activeModal).toBe('command-palette')

    const reopened = createAppCommandHandlers(minimalShortcutState())
    expect(reopened.get('app.commandPalette')?.()).toBe(true)
    expect(useAppStore.getState().activeModal).toBe('none')
  })

  it('refuses worktree.quickOpen outside the terminal view', () => {
    const handlers = createAppCommandHandlers(minimalShortcutState({ activeView: 'settings' }))
    expect(handlers.get('worktree.quickOpen')?.()).toBe(false)
    expect(useAppStore.getState().activeModal).toBe('none')
  })

  it('opens quick-open from the terminal view', () => {
    useAppStore.setState({ activeView: 'terminal', activeWorktreeId: 'w1' })
    const handlers = createAppCommandHandlers(minimalShortcutState())
    expect(handlers.get('worktree.quickOpen')?.()).toBe(true)
    expect(useAppStore.getState().activeModal).toBe('quick-open')
    useAppStore.setState({ activeView: 'terminal', activeWorktreeId: null })
  })

  it('covers the palette-runnable core actions in the dispatcher map', () => {
    const handlers = createAppCommandHandlers(minimalShortcutState())
    const expected: KeybindingActionId[] = [
      'app.commandPalette',
      'worktree.quickOpen',
      'worktree.palette',
      'app.settings',
      'workspace.create',
      'tab.newTerminal',
      'tab.newBrowser',
      'tab.newMarkdown',
      'tab.reopenClosed',
      'tab.close',
      'tab.closeAll',
      'tab.previousRecent',
      'tab.nextSameType',
      'tab.previousSameType',
      'tab.nextAllTypes',
      'tab.previousAllTypes',
      'tab.nextTerminal',
      'tab.previousTerminal',
      'tab.openQuickCommandsMenu',
      'dashboard.toggle'
    ]
    for (const actionId of expected) {
      expect(handlers.get(actionId), `missing handler for ${actionId}`).toBeDefined()
    }
  })
})
