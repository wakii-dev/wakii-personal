import { useCallback, useEffect, useRef } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { Virtualizer } from '@tanstack/react-virtual'
import { useAppStore } from '@/store'
import type { OpenFile } from '@/store/slices/editor'
import type { FileExplorerRowProjection } from './file-explorer-row-projection'

/** SC2: rapid tab switches reveal only the last active file, once. */
export const EXPLORER_AUTO_REVEAL_DEBOUNCE_MS = 150
/** Reveal highlight duration shared by the auto-reveal and manual reveal paths. */
export const EXPLORER_REVEAL_FLASH_MS = 700

type UseFileExplorerAutoRevealParams = {
  activeFileId: string | null
  activeWorktreeId: string | null
  worktreePath: string | null
  pendingExplorerReveal: { worktreeId: string; filePath: string; requestId: number } | null
  openFiles: OpenFile[]
  rowProjection: FileExplorerRowProjection
  setSelectedPath: (path: string | null) => void
  setFlashingPath: Dispatch<SetStateAction<string | null>>
  flashTimeoutRef: RefObject<number | null>
  virtualizer: Virtualizer<HTMLDivElement, Element>
}

/**
 * Auto-reveal: when the active editor file changes, scroll the explorer to show it.
 * This mirrors VS Code's explorer.autoReveal behavior.
 *
 * Reveals are debounced (SC2: rapid tab switches reveal only the last file, once)
 * and gated on the `explorerAutoReveal` setting. Files whose ancestors are collapsed
 * go through the reveal machinery (expand ancestors + scroll + flash); visible files
 * scroll directly and flash.
 */
export function useFileExplorerAutoReveal({
  activeFileId,
  activeWorktreeId,
  worktreePath,
  pendingExplorerReveal,
  openFiles,
  rowProjection,
  setSelectedPath,
  setFlashingPath,
  flashTimeoutRef,
  virtualizer
}: UseFileExplorerAutoRevealParams): void {
  const scrollFrameRef = useRef<number | null>(null)
  const debounceTimeoutRef = useRef<number | null>(null)

  const cancelScrollFrame = useCallback((): void => {
    if (scrollFrameRef.current === null) {
      return
    }
    cancelAnimationFrame(scrollFrameRef.current)
    scrollFrameRef.current = null
  }, [])

  const cancelReveal = useCallback((): void => {
    cancelScrollFrame()
    if (debounceTimeoutRef.current !== null) {
      window.clearTimeout(debounceTimeoutRef.current)
      debounceTimeoutRef.current = null
    }
  }, [cancelScrollFrame])

  useEffect(() => cancelReveal, [cancelReveal])

  // Why fresh values at fire time: the debounced callback must decide with the
  // worktree/file that are current when it fires, not when it was scheduled —
  // switching worktrees within the window must drop the stale file's reveal.
  const revealStateRef = useRef({
    activeFileId,
    activeWorktreeId,
    worktreePath,
    pendingExplorerReveal,
    openFiles,
    rowProjection,
    setSelectedPath,
    setFlashingPath,
    flashTimeoutRef,
    virtualizer
  })
  revealStateRef.current = {
    activeFileId,
    activeWorktreeId,
    worktreePath,
    pendingExplorerReveal,
    openFiles,
    rowProjection,
    setSelectedPath,
    setFlashingPath,
    flashTimeoutRef,
    virtualizer
  }

  const previousActiveFileIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (activeFileId === previousActiveFileIdRef.current) {
      return
    }
    previousActiveFileIdRef.current = activeFileId
    if (!activeFileId) {
      return
    }

    if (debounceTimeoutRef.current !== null) {
      window.clearTimeout(debounceTimeoutRef.current)
    }
    debounceTimeoutRef.current = window.setTimeout(() => {
      debounceTimeoutRef.current = null
      const current = revealStateRef.current
      if (current.activeFileId !== activeFileId || current.pendingExplorerReveal !== null) {
        return
      }
      runAutoReveal(current)
    }, EXPLORER_AUTO_REVEAL_DEBOUNCE_MS)
  }, [
    activeFileId,
    activeWorktreeId,
    worktreePath,
    pendingExplorerReveal,
    openFiles,
    rowProjection
  ])
}

function runAutoReveal(current: {
  activeFileId: string | null
  activeWorktreeId: string | null
  worktreePath: string | null
  openFiles: OpenFile[]
  rowProjection: FileExplorerRowProjection
  setSelectedPath: (path: string | null) => void
  setFlashingPath: Dispatch<SetStateAction<string | null>>
  flashTimeoutRef: RefObject<number | null>
  virtualizer: Virtualizer<HTMLDivElement, Element>
}): void {
  const {
    activeFileId,
    activeWorktreeId,
    worktreePath,
    openFiles,
    rowProjection,
    setSelectedPath,
    setFlashingPath,
    flashTimeoutRef,
    virtualizer
  } = current

  if (!activeFileId || !activeWorktreeId || !worktreePath) {
    return
  }

  // Why: markdown preview tabs are separate UI surfaces, but they still map
  // to one concrete file on disk and should keep Explorer selection in sync
  // just like a normal edit tab. Diffs and conflict-review tabs do not.
  const activeFile = openFiles.find((f) => f.id === activeFileId)
  if (
    !activeFile ||
    activeFile.worktreeId !== activeWorktreeId ||
    (activeFile.mode !== 'edit' && activeFile.mode !== 'markdown-preview')
  ) {
    return
  }

  const settings = useAppStore.getState().settings
  if (settings?.explorerAutoReveal === false) {
    return
  }

  const flashReveal = (): void => {
    setFlashingPath(activeFile.filePath)
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current)
    }
    flashTimeoutRef.current = window.setTimeout(() => {
      setFlashingPath((path) => (path === activeFile.filePath ? null : path))
      flashTimeoutRef.current = null
    }, EXPLORER_REVEAL_FLASH_MS)
  }

  if (rowProjection.hasPath(activeFile.filePath)) {
    // File is already visible in the tree — select, flash, and scroll to it.
    setSelectedPath(activeFile.filePath)
    flashReveal()
    const targetIndex = rowProjection.getIndexByPath(activeFile.filePath)
    if (targetIndex !== null) {
      virtualizer.scrollToIndex(targetIndex, { align: 'auto' })
    }
  } else {
    // File's ancestor folders aren't expanded — use the reveal machinery
    // to expand them, scroll, and flash.
    useAppStore.setState({
      pendingExplorerReveal: {
        worktreeId: activeWorktreeId,
        filePath: activeFile.filePath,
        requestId: Date.now()
      }
    })
  }
}
