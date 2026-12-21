import { describe, expect, it } from 'vitest'
import type { TreeNode } from './file-explorer-types'
import {
  FILE_EXPLORER_TYPE_AHEAD_RESET_MS,
  isFileExplorerTypeAheadKey,
  pushFileExplorerTypeAheadBuffer,
  resolveFileExplorerTypeAheadIndex
} from './file-explorer-type-ahead'

function row(name: string): TreeNode {
  return { name, path: `/repo/${name}`, relativePath: name, isDirectory: false, depth: 0 }
}

const rows = ['alpha.ts', 'beta.ts', 'gamma.md', 'Alpha2.ts'].map((name) => row(name))

describe('file explorer type-ahead (VSCode parity)', () => {
  it('jumps to the first row whose name starts with the typed character', () => {
    expect(resolveFileExplorerTypeAheadIndex(rows, 'b', 0)).toBe(1)
  })

  it('matches case-insensitively and extends the buffer across characters', () => {
    expect(resolveFileExplorerTypeAheadIndex(rows, 'al', 0)).toBe(0)
    expect(resolveFileExplorerTypeAheadIndex(rows, 'alp', 0)).toBe(0)
    expect(resolveFileExplorerTypeAheadIndex(rows, 'gam', 0)).toBe(2)
  })

  it('searches after the focused row first, wrapping to the top', () => {
    expect(resolveFileExplorerTypeAheadIndex(rows, 'al', 1)).toBe(3)
    expect(resolveFileExplorerTypeAheadIndex(rows, 'be', 3)).toBe(1)
  })

  it('returns null when no row matches the buffer', () => {
    expect(resolveFileExplorerTypeAheadIndex(rows, 'zz', 0)).toBeNull()
    expect(resolveFileExplorerTypeAheadIndex([], 'a', 0)).toBeNull()
  })

  it('a repeated sole character restarts the buffer; distinct characters extend it', () => {
    expect(pushFileExplorerTypeAheadBuffer('a', 'a')).toBe('a')
    expect(pushFileExplorerTypeAheadBuffer('a', 'l')).toBe('al')
    expect(pushFileExplorerTypeAheadBuffer('', 'a')).toBe('a')
  })

  it('only bare printable characters are type-ahead keys', () => {
    expect(
      isFileExplorerTypeAheadKey({ key: 'a', altKey: false, ctrlKey: false, metaKey: false })
    ).toBe(true)
    expect(
      isFileExplorerTypeAheadKey({ key: 'A', altKey: false, ctrlKey: false, metaKey: false })
    ).toBe(true)
    expect(
      isFileExplorerTypeAheadKey({
        key: 'ArrowDown',
        altKey: false,
        ctrlKey: false,
        metaKey: false
      })
    ).toBe(false)
    expect(
      isFileExplorerTypeAheadKey({ key: 'a', altKey: false, ctrlKey: true, metaKey: false })
    ).toBe(false)
    expect(
      isFileExplorerTypeAheadKey({ key: 'a', altKey: false, ctrlKey: false, metaKey: true })
    ).toBe(false)
  })

  it('keeps the documented 700ms reset window', () => {
    expect(FILE_EXPLORER_TYPE_AHEAD_RESET_MS).toBe(700)
  })
})
