import type React from 'react'
import { SearchFilters } from '../content-search/SearchFilters'
import { SearchQueryRow } from '../content-search/SearchQueryRow'
import { useSearchFiltersDisclosure } from '../content-search/use-search-filters-disclosure'
import type { CombinedSearchFieldState, CombinedSearchFilters } from './combined-search-types'

export function CombinedSearchStrip({
  inputRef,
  field,
  filters,
  worktreeId
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  field: CombinedSearchFieldState
  filters: CombinedSearchFilters
  worktreeId: string | null
}): React.JSX.Element {
  const disclosure = useSearchFiltersDisclosure(
    worktreeId,
    filters.includePattern,
    filters.excludePattern
  )

  return (
    <div
      className="border-b border-border px-2 py-2"
      data-ignore-file-explorer-keys="true"
      onBlur={(event) => {
        const next = event.relatedTarget
        if (!(next instanceof Node && event.currentTarget.contains(next))) {
          field.onLeave()
        }
      }}
    >
      <SearchQueryRow
        inputRef={inputRef}
        query={field.query}
        loading={field.loading}
        caseSensitive={field.caseSensitive}
        wholeWord={field.wholeWord}
        useRegex={field.useRegex}
        onQueryChange={(event) => field.onQueryChange(event.currentTarget.value)}
        onKeyDown={field.onKeyDown}
        onClearSearch={field.onClear}
        onToggleCaseSensitive={field.onToggleCaseSensitive}
        onToggleWholeWord={field.onToggleWholeWord}
        onToggleRegex={field.onToggleRegex}
        // The combined search has no replace row; the shared query row still requires the seams.
        history={[]}
        historyOpen={false}
        replaceVisible={false}
        replaceQuery=""
        replaceDisabledReason={null}
        hasReplaceUndo={false}
        onReplaceUndo={() => {}}
        onToggleReplaceVisible={() => {}}
        onReplaceQueryChange={() => {}}
        onReplaceAll={() => {}}
        onHistoryFocus={() => {}}
        onHistoryBlur={() => {}}
        onHistorySelect={() => {}}
      />
      <SearchFilters {...filters} {...disclosure.filters} />
    </div>
  )
}
