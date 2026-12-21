import type { PreloadApi } from '../../../../../preload/api-types'
import { mutateGitPath, mutateGitPaths, resolveGitConflict } from './web-git-mutations'
import { toRuntimeWorktreeSelector } from '../../../runtime/rpc/targets/runtime-worktree-selector'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { resolveRuntimeWorktreeByPath } from '../workspaces/web-runtime-worktree-catalog'
import { requireGitStageWorktreeScopeReceipt } from '../../../../../shared/git/paths/git-stage-worktree-scope'

type WebGitApi = NonNullable<Partial<PreloadApi>['git']>

/** The staging lane of the web client's git API: stage, unstage, discard and conflict resolution. */
export function createWebGitStagingApi(): Pick<
  WebGitApi,
  'stage' | 'resolveConflict' | 'bulkStage' | 'unstage' | 'bulkUnstage' | 'discard' | 'bulkDiscard'
> {
  return {
    stage: async ({ worktreePath, filePath }) => mutateGitPath('git.stage', worktreePath, filePath),
    resolveConflict: async ({ worktreePath, filePath, resolution }) =>
      resolveGitConflict(worktreePath, filePath, resolution),
    bulkStage: async ({ worktreePath, filePaths, scope }) => {
      if (!scope) {
        return mutateGitPaths('git.bulkStage', worktreePath, filePaths)
      }
      const worktree = await resolveRuntimeWorktreeByPath(worktreePath)
      // Why no paths: an older host strips `scope` and stages `filePaths`, so an empty list makes that a no-op.
      const reply = await callRuntimeResult<unknown>('git.bulkStage', {
        worktree: toRuntimeWorktreeSelector(worktree.id),
        filePaths: [],
        scope
      })
      requireGitStageWorktreeScopeReceipt(reply, scope)
    },
    unstage: async ({ worktreePath, filePath }) =>
      mutateGitPath('git.unstage', worktreePath, filePath),
    bulkUnstage: async ({ worktreePath, filePaths }) =>
      mutateGitPaths('git.bulkUnstage', worktreePath, filePaths),
    discard: async ({ worktreePath, filePath }) =>
      mutateGitPath('git.discard', worktreePath, filePath),
    bulkDiscard: async ({ worktreePath, filePaths }) => {
      for (const filePath of filePaths) {
        await mutateGitPath('git.discard', worktreePath, filePath)
      }
    }
  }
}
