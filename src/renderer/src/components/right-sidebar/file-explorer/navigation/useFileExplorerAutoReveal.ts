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

  // Why fresh values at fire time: the debounced callback must decide with the
  // worktree/file that are current when it fires, not when it was scheduled —
  // switching worktrees within the window must drop the stale file's reveal.
  const revealStateRef = useRef({
