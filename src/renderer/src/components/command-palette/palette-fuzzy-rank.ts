// Fuzzy subsequence ranking for the ⌘⇧P command palette (design B — sf-1-palette-b.html):
// score = consecutive +6 / word-boundary +5 / base +2, title weight ×3, id weight ×1.
export type FuzzyMatch = { score: number; indices: number[] }

export type RankedPaletteEntry<Entry> = {
  entry: Entry
  score: number
  /** Indices into the title of the matched characters, for highlight rendering. */
  highlightIndices: number[]
}

const WORD_BOUNDARY_PATTERN = /[^a-z0-9]/

export function fuzzyMatchQuery(query: string, text: string): FuzzyMatch | null {
  if (query === '') {
    return { score: 0, indices: [] }
  }
  const needle = query.toLowerCase()
  const haystack = text.toLowerCase()
  let needleIndex = 0
  let previousMatchIndex = -2
  let score = 0
  const indices: number[] = []
  for (let i = 0; i < haystack.length && needleIndex < needle.length; i += 1) {
    if (haystack[i] !== needle[needleIndex]) {
      continue
    }
    const consecutive = i === previousMatchIndex + 1
    const wordBoundary = i === 0 || WORD_BOUNDARY_PATTERN.test(haystack[i - 1])
    score += (consecutive ? 6 : 2) + (wordBoundary ? 5 : 0)
    indices.push(i)
    previousMatchIndex = i
    needleIndex += 1
  }
  return needleIndex === needle.length ? { score, indices } : null
}

/**
 * Ranks palette entries for a query: subsequence match on title (×3) and id (×1),
 * sorted score-desc, then shorter title, then id — so equal-score matches stay deterministic.
 * An empty query keeps every entry with score 0 (caller applies recent-first ordering).
 */
export function rankPaletteEntries<Entry>(
  query: string,
  entries: readonly Entry[],
  getTitle: (entry: Entry) => string,
  getId: (entry: Entry) => string
): RankedPaletteEntry<Entry>[] {
  const ranked: RankedPaletteEntry<Entry>[] = []
  for (const entry of entries) {
    if (query === '') {
      ranked.push({ entry, score: 0, highlightIndices: [] })
      continue
    }
    const titleMatch = fuzzyMatchQuery(query, getTitle(entry))
    const idMatch = fuzzyMatchQuery(query, getId(entry))
    if (!titleMatch && !idMatch) {
      continue
    }
    ranked.push({
      entry,
      score: (titleMatch ? titleMatch.score * 3 : 0) + (idMatch ? idMatch.score : 0),
      // Why: highlight indices are title-relative — an id-only match must not paint the title.
      highlightIndices: titleMatch ? titleMatch.indices : []
    })
  }
  if (query === '') {
    return ranked
  }
  return ranked.sort(
    (a, b) =>
      b.score - a.score ||
      getTitle(a.entry).length - getTitle(b.entry).length ||
      getId(a.entry).localeCompare(getId(b.entry))
  )
}
