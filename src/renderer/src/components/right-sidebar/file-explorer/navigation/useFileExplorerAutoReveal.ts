import { useCallback, useEffect, useRef } from 'react'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import type { Virtualizer } from '@tanstack/react-virtual'
import { getRelativePathInsideRoot } from '@/lib/path'
import { useAppStore } from '@/store/index'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import type { FileExplorerRowProjection } from '../tree/file-explorer-row-projection'

/** SC2: rapid tab switches reveal only the last active file, once. */
export const EXPLORER_AUTO_REVEAL_DEBOUNCE_MS = 150
/** Reveal highlight duration shared by the auto-reveal and manual reveal paths. */
export const EXPLORER_REVEAL_FLASH_MS = 700

type UseFileExplorerAutoRevealParams = {
  activeFileId: string | null
  activeWorktreeId: string | null
  worktreePath: string | null
  displayRootPath?: string | null
  pendingExplorerReveal: { worktreeId: string; filePath: string; requestId: number } | null
  openFiles: OpenFile[]
  hasNameFilterQuery: boolean
  rowProjection: FileExplorerRowProjection
  selectedPath: string | null
  setSelectedPath: (path: string | null) => void
  setFlashingPath: Dispatch<SetStateAction<string | null>>
  flashTimeoutRef: RefObject<number | null>
  virtualizer: Virtualizer<HTMLDivElement, Element>
}

<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/navigation/useFileExplorerAutoReveal.ts
/** Follow active editor files without flashing; expand collapsed ancestors through the reveal machinery. */
=======
/**
 * Auto-reveal: when the active editor file changes, scroll the explorer to show it.
 * This mirrors VS Code's explorer.autoReveal behavior.
 *
 * Reveals are debounced (SC2: rapid tab switches reveal only the last file, once)
 * and gated on the `explorerAutoReveal` setting. Files whose ancestors are collapsed
 * go through the reveal machinery (expand ancestors + scroll + flash); visible files
 * scroll directly and flash.
 */
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/useFileExplorerAutoReveal.ts
export function useFileExplorerAutoReveal({
  activeFileId,
  activeWorktreeId,
  worktreePath,
  displayRootPath = worktreePath,
  pendingExplorerReveal,
  openFiles,
  hasNameFilterQuery,
  rowProjection,
  selectedPath,
  setSelectedPath,
  setFlashingPath,
  flashTimeoutRef,
  virtualizer
}: UseFileExplorerAutoRevealParams): void {
<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/navigation/useFileExplorerAutoReveal.ts
  const prevActiveFileIdRef = useRef<string | null>(null)
  const realTreeRevealedFileIdRef = useRef<string | null>(null)
  const handledSelectionRef = useRef<string | null>(null)
=======
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/useFileExplorerAutoReveal.ts
  const scrollFrameRef = useRef<number | null>(null)
  const debounceTimeoutRef = useRef<number | null>(null)

  const cancelScrollFrame = useCallback((): void => {
    if (scrollFrameRef.current === null) {
      return
    }
    cancelAnimationFrame(scrollFrameRef.current)
    scrollFrameRef.current = null
  }, [])

<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/navigation/useFileExplorerAutoReveal.ts
  useEffect(() => cancelScrollFrame, [cancelScrollFrame])

  useEffect(() => {
    const realTreeVisible = Boolean(worktreePath) && !hasNameFilterQuery
    // Why: a file handled among name-filter rows is revealed in the real tree once the filter clears.
    // A hidden tree leaves it unhandled, unless a kept name filter would be cleared by that reveal.
    const sameActiveFile = activeFileId === prevActiveFileIdRef.current
    if (sameActiveFile) {
      if (!realTreeVisible || realTreeRevealedFileIdRef.current === activeFileId) {
        return
      }
    } else if (!worktreePath && !hasNameFilterQuery) {
      prevActiveFileIdRef.current = null
      return
    } else {
      handledSelectionRef.current = selectedPath
    }
    prevActiveFileIdRef.current = activeFileId
    realTreeRevealedFileIdRef.current = realTreeVisible ? activeFileId : null
=======
  const cancelReveal = useCallback((): void => {
    cancelScrollFrame()
    if (debounceTimeoutRef.current !== null) {
      window.clearTimeout(debounceTimeoutRef.current)
      debounceTimeoutRef.current = null
    }
  }, [cancelScrollFrame])
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/useFileExplorerAutoReveal.ts

  useEffect(() => cancelReveal, [cancelReveal])

<<<<<<< HEAD:src/renderer/src/components/right-sidebar/file-explorer/navigation/useFileExplorerAutoReveal.ts
    // Don't override a pending manual reveal (e.g. from Source Control "Reveal in Explorer")
    if (pendingExplorerReveal) {
      return
    }

    // Markdown previews own concrete files and sync selection; diff/conflict surfaces do not.
    const activeFile = openFiles.find((f) => f.id === activeFileId)
    if (
      !activeFile ||
      activeFile.worktreeId !== activeWorktreeId ||
      (activeFile.mode !== 'edit' && activeFile.mode !== 'markdown-preview')
    ) {
      return
    }

    const filePath = activeFile.filePath
    if (getRelativePathInsideRoot(filePath, displayRootPath) === null) {
      return
    }
    // Why: after the name filter clears, keep a row the user selected since the file was handled.
    if (
      sameActiveFile &&
      selectedPath !== filePath &&
      selectedPath !== handledSelectionRef.current
    ) {
      return
    }

    if (rowProjection.hasPath(filePath)) {
      setSelectedPath(filePath)
      handledSelectionRef.current = filePath
      const targetIndex = rowProjection.getIndexByPath(filePath)
      if (targetIndex !== null) {
        cancelScrollFrame()
        scrollFrameRef.current = requestAnimationFrame(() => {
          scrollFrameRef.current = null
          virtualizer.scrollToIndex(targetIndex, { align: 'auto' })
        })
      }
    } else {
      // Queuing the reveal expands the real tree and clears a name filter, so it is handled.
      realTreeRevealedFileIdRef.current = activeFileId
      useAppStore.setState({
        pendingExplorerReveal: {
          worktreeId: activeWorktreeId,
          filePath,
          requestId: Date.now(),
          flash: false
        }
      })
    }
  }, [
=======
  // Why fresh values at fire time: the debounced callback must decide with the
  // worktree/file that are current when it fires, not when it was scheduled —
  // switching worktrees within the window must drop the stale file's reveal.
  const revealStateRef = useRef({
>>>>>>> sf-2-explorer-vscode:src/renderer/src/components/right-sidebar/useFileExplorerAutoReveal.ts
    activeFileId,
    activeWorktreeId,
    worktreePath,
    displayRootPath,
    pendingExplorerReveal,
    openFiles,
    hasNameFilterQuery,
    rowProjection,
    selectedPath,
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
