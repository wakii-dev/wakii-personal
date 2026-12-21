import type { DirCache, TreeNode } from './file-explorer-types'

export type CompactFoldContext = {
  dirCache: Record<string, DirCache>
  expanded: Set<string>
  isRowHidden: (row: TreeNode) => boolean
}

export type CompactFoldResult = {
  /** Display node: path/relativePath/status of the deepest dir, name joined with '/'. */
  node: TreeNode
  /**
   * Depth adjustment for the merged node's children so they render directly
   * under it (their real depths run deeper than the compressed row).
   */
  childDepthDelta: number
}

/**
 * Compact folders (VSCode parity): an expanded directory whose subtree is one
 * visible directory chain renders as a single node — `a/b/c` — carrying the
 * deepest dir's path plus every merged real path for whole-chain toggling.
 * Null when the row starts no chain (zero, 2+, or hidden-only children).
 */
export function foldCompactDirectoryChain(
  row: TreeNode,
  ctx: CompactFoldContext
): CompactFoldResult | null {
  if (!row.isDirectory || !ctx.expanded.has(row.path)) {
    return null
  }

  const chainPaths = [row.path]
  const chainNames = [row.name]
  let deepest = row
  for (;;) {
    const singleVisibleDirChild = getSingleVisibleDirChild(deepest.path, ctx)
    if (!singleVisibleDirChild) {
      break
    }
    deepest = singleVisibleDirChild
    chainPaths.push(deepest.path)
    chainNames.push(deepest.name)
  }

  if (chainPaths.length === 1) {
    return null
  }

  return {
    node: {
      ...deepest,
      name: chainNames.join('/'),
      // The compressed row renders at the shallowest dir's level.
      depth: row.depth,
      compactChainPaths: chainPaths
    },
    childDepthDelta: row.depth - deepest.depth
  }
}

function getSingleVisibleDirChild(dirPath: string, ctx: CompactFoldContext): TreeNode | null {
  const cached = ctx.dirCache[dirPath]
  if (!cached?.children.length) {
    return null
  }
  let single: TreeNode | null = null
  for (const child of cached.children) {
    if (ctx.isRowHidden(child)) {
      continue
    }
    if (single !== null || !child.isDirectory) {
      return null
    }
    single = child
  }
  return single
}
