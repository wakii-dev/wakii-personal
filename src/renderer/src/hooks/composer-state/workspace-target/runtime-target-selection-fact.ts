import { CLIENT_PLATFORM } from '@/lib/workspace/creation/new-workspace'
import { getLocalRepoProjectExecutionRuntimeContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { resolveRepoExecutionHostPlatform } from '@/runtime/hosts/platform/execution-host-facts'
import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { selectProjectFirstReason } from './runtime-target-selection-copy'
import type { ComposerRuntimeTargetSelectionInput } from '../composer-target-input-contracts'
import type { ExecutionHostPlatformFact } from '@/runtime/hosts/platform/execution-host-platform-fact'

type FactInput = ComposerRuntimeTargetSelectionInput &
  Pick<AppState, 'sshConnectionStates' | 'sshStateByEnvironment'> & {
    selectedRepo: ComposerRuntimeTargetSelectionInput['repos'][number] | null | undefined
    /** The store's per-environment runtime status view. */
    runtimeStatusByEnvironmentId: RuntimeStatuses
  }

/** The selected repo's launch platform fact, or the project-first withholding answer. */
export function selectRepoAgentLaunchFact({
  activeRepoId,
  projects,
  repos,
  runtimeStatusByEnvironmentId,
  selectedRepo,
  settings,
  sshConnectionStates,
  sshStateByEnvironment,
  worktreesByRepo
}: FactInput): ExecutionHostPlatformFact {
  if (!selectedRepo) {
    return { kind: 'withheld', reason: selectProjectFirstReason(), recovery: 'refreshProjects' }
  }
  return resolveRepoExecutionHostPlatform(
    { sshConnectionStates, sshStateByEnvironment },
    runtimeStatusByEnvironmentId,
    selectedRepo,
    () =>
      getLocalRepoProjectExecutionRuntimeContext(
        {
          activeRepoId,
          activeWorktreeId: null,
          projects,
          repos,
          settings,
          worktreesByRepo
        },
        selectedRepo.id,
        CLIENT_PLATFORM
      )
  )
}
