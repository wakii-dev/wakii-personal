import {
  getGeneratedWorktreeCreateCandidate,
  getWorktreeCreateCandidate
} from '../../../workspaces/creation/worktree-create-candidates'

/** Tách khỏi runtime-local-worktree-create-candidate.ts (warden lint max-lines); logic giữ nguyên. */
export function candidateNamesForSuffix(
  args: { shouldRetireGeneratedName: boolean; sanitizedName: string; requestedName: string },
  suffix: number,
  exhaustedTiers: number | undefined
): { effectiveSanitizedName: string; effectiveRequestedName: string } {
  const effectiveSanitizedName = args.shouldRetireGeneratedName
    ? getGeneratedWorktreeCreateCandidate(args.sanitizedName, suffix, exhaustedTiers)
    : getWorktreeCreateCandidate(args.sanitizedName, suffix)
  const effectiveRequestedName = args.shouldRetireGeneratedName
    ? effectiveSanitizedName
    : args.requestedName.trim()
      ? getWorktreeCreateCandidate(args.requestedName, suffix)
      : effectiveSanitizedName
  return { effectiveSanitizedName, effectiveRequestedName }
}

import {
  computeWorktreePath,
  ensurePathWithinWorkspace,
  type getWorktreePathSettings
} from '../../../ipc/worktrees/paths/worktree-logic'
import { assertNoPendingWorktreeRemovalConflict } from '../../../workspaces/removal/worktree-removal-table'
import { resolveCreateBranchName } from './runtime-worktree-create-git'
import { getRetiredNameRegistryForRepo } from '../../../workspaces/removal/retirement/worktree-name-retirement'
import { createRetiredNameLookup } from '../../../../shared/worktree/naming/retired-name-registry'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { Repo } from '../../../../shared/repository/repo-types'
type CandidateSettings = ReturnType<typeof getWorktreePathSettings> & {
  branchPrefix: string
  branchPrefixCustom?: string
}

export async function retiredNameRegistryOrNull(
  store: RuntimeStore | undefined,
  repo: Repo,
  settings: CandidateSettings,
  shouldRetireGeneratedName: boolean
): Promise<{ isRetiredName: (name: string) => boolean; exhaustedTiers: number } | null> {
  const registry =
    shouldRetireGeneratedName &&
    store?.getRetiredWorktreeNameRegistry &&
    store.addRetiredWorktreeName &&
    store.mergeRetiredWorktreeNames
      ? await getRetiredNameRegistryForRepo(
          store as Parameters<typeof getRetiredNameRegistryForRepo>[0],
          repo,
          store.getRepos(),
          settings
        )
      : null
  return registry
    ? {
        isRetiredName: createRetiredNameLookup(registry),
        exhaustedTiers: registry.exhaustedTiers
      }
    : null
}

/** Tách khỏi candidate file (warden lint max-lines): pre-check legacy tên trùng removal đang chờ. */
export async function assertNoPendingConflictForLegacyName(args: {
  repoPath: string
  sanitizedName: string
  branchSafeName: string
  worktreePathSettings: ReturnType<typeof getWorktreePathSettings>
  workspaceRoot: string
  branchNameOverride?: string
  settings: CandidateSettings
  username: string
  gitOptions: { wslDistro?: string }
}): Promise<void> {
  assertNoPendingWorktreeRemovalConflict(args.repoPath, {
    worktreePath:
      args.branchNameOverride === undefined && args.sanitizedName
        ? ensurePathWithinWorkspace(
            computeWorktreePath(args.sanitizedName, args.repoPath, args.worktreePathSettings),
            args.workspaceRoot
          )
        : undefined,
    branch:
      args.branchNameOverride ||
      (await resolveCreateBranchName(
        args.repoPath,
        undefined,
        args.branchSafeName,
        args.settings,
        args.username,
        args.gitOptions
      ))
  })
}
