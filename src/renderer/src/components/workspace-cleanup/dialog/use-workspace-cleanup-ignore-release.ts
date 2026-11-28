import { useCallback, type Dispatch, type SetStateAction } from 'react'
import type { WorkspaceCleanupCandidate } from '../../../../../shared/workspace-cleanup/workspace-cleanup'
import { getWorkspaceCleanupCandidateIdentity } from '../../../../../shared/workspace-cleanup/workspace-cleanup-host-identity'
import { useWorkspaceCleanupIgnore } from '../browse/use-workspace-cleanup-ignore'

/** Ignore/Restore touches only that row: once the change is committed it leaves or re-enters
 *  the list (at the end), and nothing else moves. */
export function useWorkspaceCleanupIgnoreRelease({
  setSelectedIds,
  releaseRows
}: {
  setSelectedIds: Dispatch<SetStateAction<Set<string>>>
  releaseRows: (identities: readonly string[]) => void
}): {
  ignoreCandidate: (candidate: WorkspaceCleanupCandidate) => void
  restoreCandidate: (candidate: WorkspaceCleanupCandidate) => void
} {
  const { ignoreCandidate: recordIgnore, restoreCandidate: recordRestore } =
    useWorkspaceCleanupIgnore(setSelectedIds)
  const ignoreCandidate = useCallback(
    (candidate: WorkspaceCleanupCandidate) => {
      void recordIgnore(candidate).then((done) => {
        if (done) {
          releaseRows([getWorkspaceCleanupCandidateIdentity(candidate)])
        }
      })
    },
    [recordIgnore, releaseRows]
  )
  const restoreCandidate = useCallback(
    (candidate: WorkspaceCleanupCandidate) => {
      void recordRestore(candidate).then((done) => {
        if (done) {
          releaseRows([getWorkspaceCleanupCandidateIdentity(candidate)])
        }
      })
    },
    [recordRestore, releaseRows]
  )
  return { ignoreCandidate, restoreCandidate }
}
