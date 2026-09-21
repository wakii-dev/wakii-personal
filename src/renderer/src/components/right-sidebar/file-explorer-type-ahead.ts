import type { TreeNode } from './file-explorer-types'

/** VSCode explorer type-ahead: the buffer clears after this idle window. */
export const FILE_EXPLORER_TYPE_AHEAD_RESET_MS = 700

/** Single printable character with no modifiers — the only keys type-ahead consumes. */
export function isFileExplorerTypeAheadKey(event: {
  key: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}): boolean {
  return event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey
}

/**
 * Resolve the row the accumulated type-ahead buffer should land on: the first
 * visible row whose name starts with the buffer, case-insensitive. A fresh
 * one-character buffer searches strictly after `fromIndex` (wrapping); an
 * extended buffer re-matches from the current row inclusively — VSCode keeps
 * the focused row when its name still matches the longer prefix. Null when
 * nothing matches.
 */
export function resolveFileExplorerTypeAheadIndex(
  rows: readonly TreeNode[],
  buffer: string,
  fromIndex: number | null
): number | null {
  if (buffer.length === 0 || rows.length === 0) {
    return null
  }
  const needle = buffer.toLowerCase()
  const start = fromIndex === null ? 0 : fromIndex
  const firstOffset = buffer.length === 1 ? 1 : 0
  for (let offset = firstOffset; offset < rows.length; offset += 1) {
    const index = (start + offset) % rows.length
    if (rows[index].name.toLowerCase().startsWith(needle)) {
      return index
    }
  }
  return null
}

/** Extend the buffer with the typed character; a repeated sole character cycles matches. */
export function pushFileExplorerTypeAheadBuffer(buffer: string, key: string): string {
  if (buffer.length > 0 && buffer !== key) {
    return buffer + key
  }
  return key
}
