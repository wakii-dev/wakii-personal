import { useEffect, useMemo } from 'react'
import { useAppStore } from '@/store'
import type { DirCache, TreeNode } from './file-explorer-types'
import type { FileExplorerRowProjection } from './file-explorer-row-projection'

type UseFileExplorerCompactChainOptions = {
  activeWorktreeId: string | null
  enabled: boolean
  rowProjection: FileExplorerRowProjection
  expanded: Set<string>
  dirCache: Record<string, DirCache>
  loadingDirPaths: ReadonlySet<string>
  loadDir: (
    dirPath: string,
    depth: number,
    options?: { force?: boolean; failOnError?: boolean }
  ) => Promise<boolean>
}

/**
 * Compact-folders chain upkeep (VSCode parity): a chain can only merge levels
 * whose listings are cached, so a merged row whose deepest dir was never read
 * hides a longer chain — eagerly read each missing level. The merged dirs also
 * join the expanded set so the compressed node displays open, matching the
 * user's expansion of its top.
 */
export function useFileExplorerCompactChain({
  activeWorktreeId,
  enabled,
  rowProjection,
  expanded,
  dirCache,
  loadingDirPaths,
  loadDir
}: UseFileExplorerCompactChainOptions): void {
  const compactChainRows = useMemo(() => {
    if (!enabled) {
      return []
    }
    const rows: TreeNode[] = []
    for (let index = 0; index < rowProjection.getVisibleCount(); index += 1) {
      const row = rowProjection.getRowAtIndex(index)
      if (row?.isDirectory && row.compactChainPaths) {
        rows.push(row)
      }
    }
    return rows
  }, [enabled, rowProjection])

  useEffect(() => {
    if (compactChainRows.length === 0 || !activeWorktreeId) {
      return
    }
    let missingExpanded: string[] | null = null
    for (const row of compactChainRows) {
      for (const chainPath of row.compactChainPaths ?? []) {
        if (!expanded.has(chainPath)) {
          ;(missingExpanded ??= []).push(chainPath)
        }
      }
    }
    if (missingExpanded !== null) {
      useAppStore.setState((state) => {
        const current = state.expandedDirs[activeWorktreeId] ?? new Set<string>()
        const next = new Set(current)
        for (const chainPath of missingExpanded ?? []) {
          next.add(chainPath)
        }
        return {
          expandedDirs: {
            ...state.expandedDirs,
            [activeWorktreeId]: next
          }
        }
      })
    }
    for (const row of compactChainRows) {
      if (dirCache[row.path] === undefined && !loadingDirPaths.has(row.path)) {
        void loadDir(row.path, row.depth)
      }
    }
  }, [activeWorktreeId, compactChainRows, dirCache, expanded, loadDir, loadingDirPaths])
}
