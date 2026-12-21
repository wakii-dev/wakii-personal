export type ExplorerUiCommand = {
  type: 'new-file' | 'new-folder'
}

type ExplorerUiListener = (command: ExplorerUiCommand) => void

let pendingCommand: ExplorerUiCommand | null = null
const listeners = new Set<ExplorerUiListener>()

/**
 * Bridge app-level entry points (command palette) to the explorer's inline-input
 * UI state. When the explorer pane is not mounted yet (sidebar closed), the last
 * command is buffered and flushed on subscribe — File: New File still works when
 * it has to open the explorer first.
 */
export function emitExplorerUiCommand(command: ExplorerUiCommand): void {
  if (listeners.size === 0) {
    pendingCommand = command
    return
  }
  for (const listener of listeners) {
    listener(command)
  }
}

export function subscribeExplorerUiCommands(listener: ExplorerUiListener): () => void {
  listeners.add(listener)
  const buffered = pendingCommand
  pendingCommand = null
  if (buffered) {
    listener(buffered)
  }
  return () => {
    listeners.delete(listener)
  }
}

export function resetExplorerUiCommandBusForTest(): void {
  pendingCommand = null
  listeners.clear()
}
