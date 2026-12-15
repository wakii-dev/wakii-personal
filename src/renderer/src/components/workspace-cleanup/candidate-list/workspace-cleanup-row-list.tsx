import React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkspaceCleanupCandidate } from '../../../../../shared/workspace-cleanup/workspace-cleanup'
import { CandidateRow, type WorkspaceCleanupDeletionPhase } from './workspace-cleanup-candidate-row'
import { buildWorkspaceCleanupPickRows } from '../browse/workspace-cleanup-presets'
import { WorkspaceCleanupCandidateList } from './workspace-cleanup-candidate-list'
import { WorkspaceCleanupEmptyState } from '../dialog/workspace-cleanup-dialog-notices'
import type { WorkspaceCleanupFacets } from '../query/workspace-cleanup-facets'
import type { WorkspaceCleanupFailure } from '@/store/slices/workspace-cleanup/workspace-cleanup-removal'
import type { WorkspaceCleanupGroup } from '../../../../../shared/workspace-cleanup/workspace-cleanup-groups'

export type WorkspaceCleanupRowListState = {
  rows: readonly WorkspaceCleanupFacets[]
  /** The dialog's "as of" clock; keeps row labels consistent with filter bucketing. */
  now: number
  /** Rows the scan produced before filtering; separates "empty fleet" from "no matches". */
  scannedCandidates: readonly WorkspaceCleanupCandidate[]
  /** Search or filters are narrowing the list, which changes why a group can be empty. */
  hasActiveFilters: boolean
  getRowGroup: (row: WorkspaceCleanupFacets) => WorkspaceCleanupGroup
  hasScanned: boolean
  loading: boolean
  deletionPhaseByIdentity: Record<string, WorkspaceCleanupDeletionPhase>
  deletingIdentities: ReadonlySet<string>
  /** Host-qualified identities (see WorkspaceCleanupFacets.identity). */
  expandedRowIds: ReadonlySet<string>
  selectedIds: ReadonlySet<string>
  /** Keyed by host-qualified identity so a failure marks only its own host's row. */
  rowFailures: Record<string, WorkspaceCleanupFailure>
  scrollElement: HTMLDivElement | null
  onClearFilters: () => void
  onToggleExpanded: (identity: string) => void
  onToggleSelected: (identity: string) => void
  onView: (candidate: WorkspaceCleanupCandidate) => void
  onIgnore: (candidate: WorkspaceCleanupCandidate) => void
  onRestore: (candidate: WorkspaceCleanupCandidate) => void
  onRemove: (candidate: WorkspaceCleanupCandidate) => void
  onForgetLocally: (candidate: WorkspaceCleanupCandidate) => void
  onDeleteAnyway: (candidate: WorkspaceCleanupCandidate) => void
}

export function WorkspaceCleanupRowList(props: WorkspaceCleanupRowListState): React.JSX.Element {
  const t = useTranslate()
  const { rows, loading, hasScanned, scannedCandidates } = props
  const scannedCount = scannedCandidates.length
  const settled = !loading && hasScanned
  return (
    <>
      {settled && scannedCount === 0 ? (
        <WorkspaceCleanupEmptyState
          title={t('components.workspace.cleanup.browse.noWorkspaces', 'No workspaces found.')}
        />
      ) : null}
      {settled && scannedCount > 0 && rows.length === 0 ? (
        props.hasActiveFilters ? (
          <WorkspaceCleanupEmptyState
            title={t(
              'components.workspace.cleanup.browse.noMatches',
              'No workspaces match these filters.'
            )}
            description={t(
              'components.workspace.cleanup.browse.noMatchesDescription',
              'Every workspace is in one list — widen a facet or clear the filters.'
            )}
            actionLabel={t('components.workspace.cleanup.browse.clearFilters', 'Clear filters')}
            onAction={props.onClearFilters}
          />
        ) : (
          <WorkspaceCleanupEmptyState
            title={t('components.workspace.cleanup.group.empty', 'No workspaces here.')}
          />
        )
      ) : null}
      <WorkspaceCleanupCandidateList
        rows={rows}
        getRowKey={(row) => row.identity}
        scrollElement={props.scrollElement}
        renderRow={(row) => {
          // The shared row derives its tag from the candidate, so the facets row is rebuilt into it.
          const pickRow = buildWorkspaceCleanupPickRows([row.candidate], props.now)[0] ?? null
          if (!pickRow) {
            return null
          }
          return (
            <CandidateRow
              key={row.identity}
              row={pickRow}
              now={props.now}
              deletionPhase={props.deletionPhaseByIdentity[row.identity]}
              failure={props.rowFailures[row.identity]}
              // Background scans leave rows interactive; only batch removal or the row’s own delete disables them.
              selected={
                props.selectedIds.has(row.identity) && !props.deletingIdentities.has(row.identity)
              }
              onToggleSelected={props.onToggleSelected}
              onDeleteAnyway={props.onDeleteAnyway}
            />
          )
        }}
      />
    </>
  )
}
