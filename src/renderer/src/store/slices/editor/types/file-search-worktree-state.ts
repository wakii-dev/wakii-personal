import type { SearchResult } from '../../../../../../shared/file-search/code-search-types'
import type { FileSearchResultOwner } from '@/lib/files/search/file-search-result-owner'
import type { SearchReplaceOp } from '@/components/right-sidebar/search-replace-op'

export type FileSearchWorktreeState = {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
  useRegex: boolean
  includePattern: string
  excludePattern: string
  results: SearchResult | null
  resultOwner: FileSearchResultOwner | null
  error?: string | null
  loading: boolean
  collapsedFiles: Set<string>
  replaceQuery: string
  replaceVisible: boolean
  replaceAllInProgress: boolean
  cancelRequested: boolean
  lastReplaceOp: SearchReplaceOp | null
  seedRequestId?: number
  focusRequestId?: number
  /** A query seed replaces the field's draft; a filters seed reruns the draft with new include/exclude. */
  seedKind?: 'query' | 'filters'
  /** In memory: the Files query is non-empty, so search results cover the tree. */
  active?: boolean
  /** In memory: identifies the field that set `active`, so only its own draft can be restored. */
  draftToken?: number
}
