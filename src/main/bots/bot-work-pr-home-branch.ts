import { splitWorktreeId } from '../../shared/worktree/id'
import { getRepoRoutingConnectionId } from '../../shared/execution-host'
import {
  folderWorkspaceKey,
  type WorkspaceKey
} from '../../shared/workspace/identity/workspace-scope'
import type { WorkspaceLineage } from '../../shared/worktree/lineage-types'
import { createScopedWorktreeReads } from '../runtime/workspaces/catalog/scoped-worktree-row-resolution'
import { normalizeLocalBranchName } from '../runtime/workspaces/catalog/runtime-worktree-selection'
import { readRemoteGitHubRepo } from './bot-work-remote-workspace'
import { workspaceOnBranch, type BotGitHubRepo, type BotPrRepo } from './bot-work-pr-branch'
import { worktreesUnderHomes } from './bot-handed-workspaces'
import { isLocalWorkspaceGone, readLocalWorkspaceMeta } from './bot-work-local-workspace'
import type { BotWorkRuntime } from './bot-work-runtime'
import type { BotWorkWorker } from './bot-work-record'

// Fork union: fork's PR-branch helpers (fork's orca-runtime-bot-pr binds them).
export type BotHomeLineage = {
  listWorkspaceLineage: () => Promise<Readonly<Record<WorkspaceKey, WorkspaceLineage>>>
}

/** The GitHub repository a worktree of this host tracks on this branch, else its origin. */
async function localGitHubRepo(
  runtime: BotWorkRuntime,
  worktreeId: string,
  branch: string
): Promise<BotGitHubRepo | null> {
  const parsed = splitWorktreeId(worktreeId)
  const repo =
    parsed &&
    runtime
      .linkStore()
      ?.getRepos()
      .find((entry) => entry.id === parsed.repoId)
  if (!repo) {
    return null
  }
  // Loaded on first use: GitHub lookups pull the git stack into whatever imports bots.
  const { getGitHubTrackedRepository } = await import('../github/client/fetch/tracked-repository')
  return getGitHubTrackedRepository(
    repo.path,
    normalizeLocalBranchName(branch),
    getRepoRoutingConnectionId(repo)
  )
}

/** The GitHub repository a worker's workspace tracks on its branch: here, or on its paired server
 *  by name. Null when it can't be told. */
export async function workerGitHubRepo(
  runtime: BotWorkRuntime,
  worker: BotWorkWorker,
  branch: string
): Promise<BotGitHubRepo | null> {
  if (worker.host !== 'local') {
    return readRemoteGitHubRepo(runtime, worker)
  }
  return worker.worktreeId ? localGitHubRepo(runtime, worker.worktreeId, branch) : null
}

/**
 * Whether a worktree under a bot's home (made there by its workers, or handed to it) has this branch
 * checked out in this repository: a pull request from it is the bot's work, even after its work row
 * closed. One that can't be read counts as not on it.
 */
export async function botHomeWorktreeOnBranch(
  runtime: BotWorkRuntime & BotHomeLineage,
  repo: BotPrRepo,
  headRef: string
): Promise<boolean> {
  const homes = runtime.bots.list().map((bot) => folderWorkspaceKey(bot.folderWorkspaceId))
  const under = worktreesUnderHomes(await runtime.listWorkspaceLineage(), homes)
  const reads = createScopedWorktreeReads()
  const exists = new Map<string, Promise<boolean>>()
  for (const worktreeId of new Set([...under.values()].flatMap((ids) => [...ids]))) {
    const store = runtime.linkStore()
    const parsed = splitWorktreeId(worktreeId)
    const wtRepo =
      store && parsed ? store.getRepos().find((entry) => entry.id === parsed.repoId) : null
    if (!store || !parsed || !wtRepo || (await isLocalWorkspaceGone(wtRepo, parsed, exists))) {
      continue
    }
    const workspace = await readLocalWorkspaceMeta(
      runtime.showManagedTerminalWorkspace,
      store,
      wtRepo,
      worktreeId,
      reads
    ).catch(() => null)
    const branch = workspace?.branch ?? null
    if (
      branch &&
      (await workspaceOnBranch(
        { branch, githubRepo: () => localGitHubRepo(runtime, worktreeId, branch) },
        repo,
        headRef
      ))
    ) {
      return true
    }
  }
  return false
}
