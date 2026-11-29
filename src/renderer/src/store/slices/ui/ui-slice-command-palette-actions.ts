import type { UISlice, UISliceGet, UISliceSet } from './ui-slice-contract'

export const COMMAND_PALETTE_RECENT_LIMIT = 5

type CommandPaletteModalStore = Pick<UISlice, 'activeModal' | 'openModal' | 'closeModal'>

/** Single owner of ⌘⇧P toggle semantics — shared by the IPC bridge and the dispatcher handler. */
export function toggleCommandPaletteModal(store: CommandPaletteModalStore): void {
  if (store.activeModal === 'command-palette') {
    store.closeModal()
    return
  }
  store.openModal('command-palette')
}

export function sanitizeCommandPaletteRecentIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const unique: string[] = []
  for (const entry of value) {
    if (typeof entry === 'string' && entry.length > 0 && !unique.includes(entry)) {
      unique.push(entry)
    }
  }
  return unique.slice(0, COMMAND_PALETTE_RECENT_LIMIT)
}

export function createUiCommandPaletteActions(set: UISliceSet, _get: UISliceGet): Partial<UISlice> {
  return {
    commandPaletteRecentIds: [],
    recordCommandPaletteRun: (commandId) =>
      set((s) => {
        const next = sanitizeCommandPaletteRecentIds([commandId, ...s.commandPaletteRecentIds])
        if (next.every((id, index) => id === s.commandPaletteRecentIds[index])) {
          return s
        }
        window.api.ui.set({ commandPaletteRecentIds: next }).catch(console.error)
        return { commandPaletteRecentIds: next }
      })
  }
}
