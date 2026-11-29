import { describe, expect, it } from 'vitest'
<<<<<<< HEAD
import type { DirCache, TreeNode } from './file-explorer/tree/file-explorer-types'
import { createVisibleFileExplorerRowProjection } from './file-explorer/tree/useFileExplorerVisibleRowProjection'

function row(relativePath: string, isDirectory = false, depth?: number): TreeNode {
  return {
    name: relativePath.split('/').at(-1) ?? relativePath,
    path: `/repo/${relativePath}`,
    relativePath,
    isDirectory,
    depth: depth ?? relativePath.split('/').length - 1
  }
}

function symlinkedRow(relativePath: string, depth = 0): TreeNode {
  return { ...row(relativePath, true, depth), isSymlink: true }
}

function cache(childrenByPath: Record<string, TreeNode[]>): Record<string, DirCache> {
  const dirCache: Record<string, DirCache> = {}
  for (const [path, children] of Object.entries(childrenByPath)) {
    dirCache[path] = { children }
  }
  return dirCache
}

function project(
  childrenByPath: Record<string, TreeNode[]>,
  expandedPaths: string[] = [],
  options?: { showDotfiles?: boolean; ignoredSet?: Set<string>; showGitIgnoredFiles?: boolean }
) {
  return createVisibleFileExplorerRowProjection(
    { dirCache: cache(childrenByPath), expanded: new Set(expandedPaths), worktreePath: '/repo' },
    {
      ignoredSet: options?.ignoredSet ?? new Set(),
      showDotfiles: options?.showDotfiles ?? true,
      showGitIgnoredFiles: options?.showGitIgnoredFiles ?? true
    }
  )
}

describe('file explorer compact folders', () => {
  it('merges a single-child folder chain into one row showing a/b/c', () => {
    const projection = project({
      '/repo': [row('a', true, 0), row('root.ts')],
      '/repo/a': [row('a/b', true, 1)],
      '/repo/a/b': [row('a/b/c', true, 2)],
      '/repo/a/b/c': [row('a/b/c/f.ts')]
    })

    expect(projection.getVisibleCount()).toBe(2)
    const compacted = projection.getRowByPath('/repo/a')
    expect(compacted?.name).toBe('a/b/c')
    expect(compacted?.isDirectory).toBe(true)
    expect(compacted?.depth).toBe(0)
    expect(projection.hasPath('/repo/a/b')).toBe(false)
  })

  it('keeps the first chain folder as the row path so a click expands one level', () => {
    const projection = project(
      {
        '/repo': [row('a', true, 0)],
        '/repo/a': [row('a/b', true, 1)],
        '/repo/a/b': [row('a/b/c', true, 2)],
        '/repo/a/b/c': [row('a/b/c/f.ts')]
      },
      ['/repo/a']
    )

    expect(projection.getVisibleSlice(0, 5).map((entry) => entry.name)).toEqual(['a', 'b/c'])
    expect(projection.getRowByPath('/repo/a/b')?.name).toBe('b/c')
  })

  it('shows each level separately once the whole chain is expanded', () => {
    const projection = project(
      {
        '/repo': [row('a', true, 0)],
        '/repo/a': [row('a/b', true, 1)],
        '/repo/a/b': [row('a/b/c', true, 2)],
        '/repo/a/b/c': [row('a/b/c/f.ts')]
      },
      ['/repo/a', '/repo/a/b', '/repo/a/b/c']
    )

    expect(projection.getVisibleSlice(0, 5).map((entry) => entry.name)).toEqual([
      'a',
      'b',
      'c',
      'f.ts'
    ])
  })

  it('does not compact a folder with more than one visible child', () => {
    const projection = project({
      '/repo': [row('a', true, 0)],
      '/repo/a': [row('a/b', true, 1), row('a/x.ts')]
    })

    expect(projection.getRowByPath('/repo/a')?.name).toBe('a')
  })

  it('does not compact when the single child is a file', () => {
    const projection = project({
      '/repo': [row('a', true, 0)],
      '/repo/a': [row('a/f.ts')]
    })

    expect(projection.getRowByPath('/repo/a')?.name).toBe('a')
  })

  it('does not compact through a symlink child', () => {
    const projection = project({
      '/repo': [row('a', true, 0)],
      '/repo/a': [symlinkedRow('a/link', 1)],
      '/repo/a/link': [row('a/link/deep.ts')]
    })

    expect(projection.getRowByPath('/repo/a')?.name).toBe('a')
  })

  it('treats a hidden dotfile child as no visible child', () => {
    const projection = project(
      {
        '/repo': [row('a', true, 0)],
        '/repo/a': [row('a/.hidden', true, 1)]
      },
      [],
      { showDotfiles: false }
    )

    expect(projection.getRowByPath('/repo/a')?.name).toBe('a')
  })

  it('treats a git-ignored child as no visible child when ignored files are hidden', () => {
    const projection = project(
      {
        '/repo': [row('a', true, 0)],
        '/repo/a': [row('a/dist', true, 1)]
      },
      [],
      { ignoredSet: new Set(['a/dist']), showGitIgnoredFiles: false }
    )

    expect(projection.getRowByPath('/repo/a')?.name).toBe('a')
  })

  it('ends the chain at an unknown listing without inventing deeper names', () => {
    const projection = project({
      '/repo': [row('a', true, 0)],
      '/repo/a': [row('a/b', true, 1)]
    })

    expect(projection.getRowByPath('/repo/a')?.name).toBe('a/b')
  })

  it('does not mutate the cached node when compacting the display name', () => {
    const childrenByPath = {
      '/repo': [row('a', true, 0)],
      '/repo/a': [row('a/b', true, 1)],
      '/repo/a/b': [row('a/b/c', true, 2)],
      '/repo/a/b/c': [row('a/b/c/f.ts')]
    }
    const dirCache = cache(childrenByPath)
    createVisibleFileExplorerRowProjection(
      { dirCache, expanded: new Set(['/repo/a']), worktreePath: '/repo' },
      { ignoredSet: new Set(), showDotfiles: true, showGitIgnoredFiles: true }
    )

    expect(dirCache['/repo']?.children[0]?.name).toBe('a')
=======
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
>>>>>>> sf-2-explorer-vscode
  })
})
