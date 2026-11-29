import { useCallback, useRef } from 'react'
import type { FileExplorerRowProjection } from './file-explorer-row-projection'
import {
  FILE_EXPLORER_TYPE_AHEAD_RESET_MS,
  isFileExplorerTypeAheadKey,
  pushFileExplorerTypeAheadBuffer,
  resolveFileExplorerTypeAheadIndex
} from './file-explorer-type-ahead'

type UseFileExplorerTypeAheadOptions = {
  rowProjection: () => FileExplorerRowProjection
  findFocusedIndex: () => number | null
  moveSelection: (targetPath: string, mode: 'replace') => void
  focusRowAtIndex: (index: number) => void
  scrollToIndex: (index: number) => void
}

/**
 * VSCode type-ahead: printable keys accumulate into a buffer (idle 700ms clears
 * it) and jump selection to the matching visible row. Returns true when the key
 * was consumed.
 */
export function useFileExplorerTypeAhead(opts: UseFileExplorerTypeAheadOptions) {
  const bufferRef = useRef('')
  const resetTimerRef = useRef<number | null>(null)

  return useCallback(
    (event: KeyboardEvent): boolean => {
      if (!isFileExplorerTypeAheadKey(event)) {
        return false
      }
      const rowProjection = opts.rowProjection()
      bufferRef.current = pushFileExplorerTypeAheadBuffer(bufferRef.current, event.key)
      const visibleRows = rowProjection.getVisibleSlice(
        0,
        Math.max(0, rowProjection.getVisibleCount() - 1)
      )
      const targetIndex = resolveFileExplorerTypeAheadIndex(
        visibleRows,
        bufferRef.current,
        opts.findFocusedIndex()
      )
      if (targetIndex !== null) {
        const targetNode = rowProjection.getRowAtIndex(targetIndex)
        if (targetNode) {
          event.preventDefault()
          opts.moveSelection(targetNode.path, 'replace')
          requestAnimationFrame(() => {
            opts.focusRowAtIndex(targetIndex)
            opts.scrollToIndex(targetIndex)
          })
        }
      }
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current)
      }
      resetTimerRef.current = window.setTimeout(() => {
        resetTimerRef.current = null
        bufferRef.current = ''
      }, FILE_EXPLORER_TYPE_AHEAD_RESET_MS)
      return true
    },
    [opts]
  )
}
