// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { buildExplorerPaletteCommands } from './explorer-palette-commands'
import {
  resetExplorerUiCommandBusForTest,
  subscribeExplorerUiCommands
} from './explorer-command-bus'
import { resolvePaletteCommandTitle } from '@/components/command-palette/palette-command-registry'

type AppStateSnapshot = ReturnType<typeof useAppStore.getState>

const initialAppState = useAppStore.getInitialState()

describe('explorer palette commands (QĐ-12 contract)', () => {
  beforeEach(() => {
    useAppStore.setState(initialAppState, true)
    resetExplorerUiCommandBusForTest()
  })

  it('registers core-source entries with i18n title keys and resolvable titles', () => {
    const entries = buildExplorerPaletteCommands()
    expect(entries.map((entry) => entry.id)).toEqual([
      'explorer.revealActive',
      'explorer.collapseAll',
      'explorer.newFile',
      'explorer.newFolder'
    ])
    for (const entry of entries) {
      expect(entry.source).toBe('core')
      expect(entry.category).toBe('file')
      expect(entry.titleKey).not.toContain(' ')
      expect(typeof entry.run).toBe('function')
      expect(resolvePaletteCommandTitle(entry)).not.toBe(entry.titleKey)
    }
  })

  it('revealActive reveals the active edit tab of the current worktree', () => {
    const revealInExplorer = vi.fn<(worktreeId: string, filePath: string) => void>()
    useAppStore.setState({
      activeWorktreeId: 'wt-1',
      activeFileId: '/repo/src/App.tsx',
      openFiles: [
        {
          id: '/repo/src/App.tsx',
          filePath: '/repo/src/App.tsx',
          relativePath: 'src/App.tsx',
          worktreeId: 'wt-1',
          language: 'typescript',
          isDirty: false,
          mode: 'edit'
        }
      ],
      revealInExplorer
    })
    runExplorerCommand('explorer.revealActive')
    expect(revealInExplorer).toHaveBeenCalledWith('wt-1', '/repo/src/App.tsx')
  })

  it('newFile opens the explorer pane and hands the command to the bus', () => {
    const revealInExplorer = vi.fn<(worktreeId: string, filePath: string) => void>()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub narrows the store's worktree lookup to the fields the command reads.
    const partialState = {
      activeWorktreeId: 'wt-1',
      getKnownWorktreeById: () => ({ id: 'wt-1', path: '/repo' }),
      revealInExplorer
    } as unknown as Partial<AppStateSnapshot>
    useAppStore.setState(partialState)
    const listener = vi.fn()
    const unsubscribe = subscribeExplorerUiCommands(listener)

    runExplorerCommand('explorer.newFile')

    expect(revealInExplorer).toHaveBeenCalledWith('wt-1', '/repo')
    expect(listener).toHaveBeenCalledWith({ type: 'new-file' })
    unsubscribe()
  })
})

function runExplorerCommand(id: string): void {
  const run = buildExplorerPaletteCommands().find((entry) => entry.id === id)?.run
  if (typeof run === 'function') {
    run()
  }
}
