import { describe, expect, it } from 'vitest'
import type { DirCache, TreeNode } from './file-explorer-types'
import { foldCompactDirectoryChain } from './file-explorer-compact-folders'

function dir(name: string, parentPath: string, depth: number): TreeNode {
  return {
    name,
    path: `${parentPath}/${name}`,
    relativePath: `${parentPath}/${name}`.replace(/^\//, ''),
    isDirectory: true,
    depth
  }
}

function file(name: string, parentPath: string, depth: number): TreeNode {
  return {
    name,
    path: `${parentPath}/${name}`,
    relativePath: `${parentPath}/${name}`.replace(/^\//, ''),
    isDirectory: false,
    depth
  }
}

function ctx(
  dirCache: Record<string, DirCache>,
  expanded: string[],
  isRowHidden: (row: TreeNode) => boolean = () => false
) {
  return { dirCache, expanded: new Set(expanded), isRowHidden }
}

describe('foldCompactDirectoryChain (compact folders)', () => {
  const repo = '/repo'
  const cache: Record<string, DirCache> = {
    [repo]: { children: [dir('a', repo, 0)] },
    '/repo/a': { children: [dir('b', '/repo/a', 1)] },
    '/repo/a/b': { children: [dir('c', '/repo/a/b', 2)] },
    '/repo/a/b/c': { children: [file('f.ts', '/repo/a/b/c', 3)] }
  }

  it('merges a single-directory chain into one display node of the deepest dir', () => {
    const root = dir('a', repo, 0)
    const folded = foldCompactDirectoryChain(
      root,
      ctx(cache, [`${repo}/a`, '/repo/a/b', '/repo/a/b/c'])
    )
    expect(folded).not.toBeNull()
    expect(folded!.node.path).toBe('/repo/a/b/c')
    expect(folded!.node.name).toBe('a/b/c')
    expect(folded!.node.compactChainPaths).toEqual([`${repo}/a`, '/repo/a/b', '/repo/a/b/c'])
    expect(folded!.node.depth).toBe(0)
    // Children of the deepest dir render directly under the compressed node.
    expect(folded!.childDepthDelta).toBe(-2)
  })

  it('stops the chain at a file sibling', () => {
    const cacheWithFile: Record<string, DirCache> = {
      [repo]: { children: [dir('a', repo, 0)] },
      '/repo/a': { children: [dir('b', '/repo/a', 1), file('x.ts', '/repo/a', 1)] }
    }
    const folded = foldCompactDirectoryChain(dir('a', repo, 0), ctx(cacheWithFile, [`${repo}/a`]))
    expect(folded).toBeNull()
  })

  it('stops the chain when the sole child is hidden by a filter', () => {
    const cacheHidden: Record<string, DirCache> = {
      [repo]: { children: [dir('a', repo, 0)] },
      '/repo/a': { children: [dir('.secret', '/repo/a', 1)] }
    }
    const folded = foldCompactDirectoryChain(
      dir('a', repo, 0),
      ctx(cacheHidden, [`${repo}/a`], (row) => row.name.startsWith('.'))
    )
    expect(folded).toBeNull()
  })

  it('does not fold a collapsed or non-directory row', () => {
    expect(foldCompactDirectoryChain(dir('a', repo, 0), ctx(cache, []))).toBeNull()
    expect(
      foldCompactDirectoryChain(file('x.ts', repo, 0), ctx(cache, [`${repo}/x.ts`]))
    ).toBeNull()
  })

  it('chains break at unloaded directories', () => {
    const folded = foldCompactDirectoryChain(dir('a', repo, 0), ctx({}, [`${repo}/a`]))
    expect(folded).toBeNull()
  })
})
