import { useAppStore } from '@/store'
import {
  registerPaletteCommandTextFallbacks,
  type PaletteCommandEntry
} from '@/components/command-palette/palette-command-registry'
import { emitExplorerUiCommand } from './explorer-command-bus'

/**
 * SF-2 explorer commands registered against the SF-1 palette contract (QĐ-12):
 * closure runs (no new keybinding definitions), source 'core', i18n title keys.
 */
const EXPLORER_TEXT_FALLBACKS: ReadonlyMap<string, { title: string; description?: string }> =
  new Map([
    [
      'explorer.revealActive',
      {
        title: 'Reveal Active File in Explorer',
        description: 'Scroll the file explorer to the file open in the editor'
      }
    ],
    [
      'explorer.newFile',
      { title: 'File Explorer: New File', description: 'Create a file in the workspace root' }
    ],
    [
      'explorer.newFolder',
      { title: 'File Explorer: New Folder', description: 'Create a folder in the workspace root' }
    ],
    [
      'explorer.collapseAll',
      { title: 'File Explorer: Collapse Folders', description: 'Collapse all expanded folders' }
    ]
  ])

registerPaletteCommandTextFallbacks(EXPLORER_TEXT_FALLBACKS)

export function buildExplorerPaletteCommands(): PaletteCommandEntry[] {
  const entries: PaletteCommandEntry[] = [
    {
      id: 'explorer.revealActive',
      titleKey: 'commandPalette.explorer.revealActive',
      descriptionKey: 'commandPalette.explorer.revealActive.description',
      category: 'file',
      when: 'hasActiveWorktree',
      run: () => {
        const state = useAppStore.getState()
        const { activeWorktreeId, activeFileId, openFiles } = state
        if (!activeWorktreeId) {
          return
        }
        const activeFile =
          openFiles.find(
            (file) =>
              file.id === activeFileId &&
              file.worktreeId === activeWorktreeId &&
              (file.mode === 'edit' || file.mode === 'markdown-preview')
          ) ?? null
        state.revealInExplorer(
          activeWorktreeId,
          activeFile?.filePath ?? state.getKnownWorktreeById(activeWorktreeId)?.path ?? ''
        )
      },
      source: 'core'
    },
    {
      id: 'explorer.collapseAll',
      titleKey: 'commandPalette.explorer.collapseAll',
      descriptionKey: 'commandPalette.explorer.collapseAll.description',
      category: 'file',
      when: 'hasActiveWorktree',
      run: () => {
        const { activeWorktreeId, collapseAllDirs } = useAppStore.getState()
        if (activeWorktreeId) {
          collapseAllDirs(activeWorktreeId)
        }
      },
      source: 'core'
    }
  ]

  for (const [id, type] of [
    ['explorer.newFile', 'new-file'],
    ['explorer.newFolder', 'new-folder']
  ] as const) {
    entries.push({
      id,
      titleKey: `commandPalette.explorer.${id.split('.')[1]}`,
      descriptionKey: `commandPalette.explorer.${id.split('.')[1]}.description`,
      category: 'file',
      when: 'hasActiveWorktree',
      run: () => {
        const state = useAppStore.getState()
        if (!state.activeWorktreeId) {
          return
        }
        // Why: the inline input lives in the explorer pane — surface it first,
        // then hand the command over (buffered if the pane is still mounting).
        state.revealInExplorer(
          state.activeWorktreeId,
          state.getKnownWorktreeById(state.activeWorktreeId)?.path ?? ''
        )
        emitExplorerUiCommand({ type })
      },
      source: 'core'
    })
  }

  return entries
}
