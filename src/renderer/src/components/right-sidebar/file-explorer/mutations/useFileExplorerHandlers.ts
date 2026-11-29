import { useCallback } from 'react'
import type React from 'react'
import type { RefObject } from 'react'
import { detectLanguage } from '../../../../../../shared/editor-language/editor-language-detect'
import { toast } from 'sonner'
import type { TreeNode } from '../tree/file-explorer-types'
import { FILE_EXPLORER_DRAGGABLE_SELECTOR } from './file-explorer-drag-scroll-marker'
        toggleDir:
          dirToggle === 'deferred'
            ? (worktreeId, dirPath) => {
                const deferredRun = createDeferredDirToggleRun({
                  compactChainPaths: node.compactChainPaths,
                  dirPath,
                  toggleDir,
                  toggleCompactDir
                })
                const run = (): void => deferredRun(worktreeId)
                pendingDirToggle.current = {
                  dirPath,
                  run,
                  timer: setTimeout(() => {
                    pendingDirToggle.current = null
                    run()
                  }, DIR_TOGGLE_DOUBLE_CLICK_MS)
                }
              }
            : toggleDir,
        canToggleDirectories,
        loadDir,
        statPath,
        markPathAsDirectory,
        setSelectedPath,
        wakiiViewer
      })
    },
    [
      activeWorktreeId,
      runtimeEnvironmentId,
      canToggleDirectories,
      loadDir,
      markPathAsDirectory,
      openFile,
      statPath,
      toggleDir,
      toggleCompactDir,
      setSelectedPath
    ]
  )

  const handleDoubleClick = useCallback(
    (node: TreeNode) => {
      if (!activeWorktreeId || node.isDirectory) {
        return
      }
      makePreviewFilePermanent(node.path)
    },
    [activeWorktreeId, makePreviewFilePermanent]
  )

  const handleWheelCapture = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      const container = scrollRef.current
      if (!container || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) {
        return
      }
      const target = e.target
      if (!(target instanceof Element) || !target.closest(FILE_EXPLORER_DRAGGABLE_SELECTOR)) {
        return
      }
      if (container.scrollHeight <= container.clientHeight) {
        return
      }
      e.preventDefault()
      container.scrollTop += e.deltaY
    },
    [scrollRef]
  )

  return { handleClick, handleDoubleClick, handleWheelCapture }
}
