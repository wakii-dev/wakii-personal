import type { Repo } from '../../../../shared/repository/repo-types'
import { WorktreeCreateCollisionError } from '../../../../shared/new-workspace/worktree-create-collision'
import type { getPRForBranch } from '../../../github/client/lookup/get-pr-for-branch'
import {
  computeWorktreePath,
  ensurePathWithinWorkspace,
  getWorktreeNameGitPlatform,
  sanitizeWorktreeName,
  sanitizeWorktreeBranchName,
  type getWorktreePathSettings
} from '../../../ipc/worktrees/paths/worktree-logic'
import { resolveWorktreeCreateDisplayNameRequest } from '../../../ipc/worktrees/creation/worktree-display-name'
import {
  getBranchConflictKind,
  getBranchConflictKindStrict,
  isBranchNamespaceBlocked
} from '../../../git/refs/resolution/repo-branch-conflict'
import {
  exactNameBranchConflict,
  exactNameTakenError
} from '../../../workspaces/creation/worktree-create-exact-name'
import {
  getBranchNameOverrideCandidate,
  getWorktreeCreateCandidate,
  WORKTREE_CREATE_MAX_SUFFIX_ATTEMPTS
} from '../../../workspaces/creation/worktree-create-candidates'
import { isGeneratedWorktreeCreateName } from '../../../../shared/new-workspace/worktree-create-retry-policy'
import type {
  RuntimeManagedWorktreeCreateArgs,
  RuntimeLocalWorktreeCreateCandidate
} from './runtime-managed-worktree-create-types'
import {
  getSelectedReviewBranch,
  isAllowedPushTargetRemoteConflict,
  isMatchingSelectedGitHubPr
} from '../../integrations/reviews/selected-review-branch'
import {
  canCheckoutExistingLocalBranch,
  getLocalGitHubPrForBranch,
  getSelectedHostedReviewForBranch,
  resolveCreateBranchName
} from './runtime-worktree-create-git'
import { runtimePathExists } from '../catalog/runtime-worktree-filesystem'
import { isWorktreePathReserved } from '../../../workspaces/creation/reserved-worktree-path'
import type { WorktreeCreatePathClaim } from '../../../workspaces/creation/worktree-create-in-flight'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { HostedReviewExecutionOptions } from '../../../source-control/hosted-review-git-options'
import type { RemoteTrackingBase } from '../../repositories/runtime-remote-fetch-controller'
import { resolveLegacyRemoteBranch } from './runtime-local-worktree-create-legacy-branch'
import { candidateNamesForSuffix } from './runtime-local-worktree-create-candidate-names'
import { assertNoPendingConflictForLegacyName, retiredNameRegistryOrNull } from './runtime-local-worktree-create-candidate-names'
import { resolveExplicitReuseBranch } from './runtime-local-worktree-create-explicit-reuse'

export async function resolveRuntimeLocalWorktreeCreateCandidate(args: {
  request: RuntimeManagedWorktreeCreateArgs
  repo: Repo
  settings: ReturnType<typeof getWorktreePathSettings> & {
    branchPrefix: string
    branchPrefixCustom?: string
  }
  worktreePathSettings: ReturnType<typeof getWorktreePathSettings>
  workspaceRoot: string
  username: string
  store?: RuntimeStore
  baseBranch: string
  remoteTrackingBase?: RemoteTrackingBase | null
  localWorktreeGitOptions: { wslDistro?: string }
  hostedReviewExecutionContext?: HostedReviewExecutionOptions
  pathClaim: WorktreeCreatePathClaim
}): Promise<RuntimeLocalWorktreeCreateCandidate> {
  const gitPlatform = getWorktreeNameGitPlatform(args.repo.path, args.localWorktreeGitOptions)
  const sanitizedName = sanitizeWorktreeName(args.request.name, gitPlatform)
  const branchSafeName = sanitizeWorktreeBranchName(args.request.name, gitPlatform)
  let effectiveRequestedName = args.request.name
  let effectiveSanitizedName = sanitizedName
  let branchName = ''
  let checkoutExistingBranch = false
  let selectedExistingLocalBranchName: string | null = null
  let branchConflictKind: 'local' | 'remote' | null = null
  let worktreePath = ''
  let worktreePathResolved = false
  const shouldRetireGeneratedName =
    args.request.nameWasGenerated === true && isGeneratedWorktreeCreateName(sanitizedName)
  const exactName = args.request.branchIntent === 'create-exact'
  const retiredNameRegistry = await retiredNameRegistryOrNull(
    args.store,
    args.repo,
    args.settings,
    shouldRetireGeneratedName
  )
  const isRetiredName = retiredNameRegistry?.isRetiredName ?? null
  if (args.request.nameWasGenerated !== true || args.request.branchNameOverride) {
    await assertNoPendingConflictForLegacyName({
      repoPath: args.repo.path,
      sanitizedName,
      branchSafeName,
      worktreePathSettings: args.worktreePathSettings,
      workspaceRoot: args.workspaceRoot,
      branchNameOverride: args.request.branchNameOverride,
      settings: args.settings,
      username: args.username,
      gitOptions: args.localWorktreeGitOptions
    })
  }
  let selectedReuseBranchName = await resolveLegacyRemoteBranch({ ...args, sanitizedName })
  if (selectedReuseBranchName) {
    branchName = selectedReuseBranchName
  }
  const explicitReuse = await resolveExplicitReuseBranch({ ...args, sanitizedName })
  if (explicitReuse) {
    branchName = explicitReuse.branchName
    checkoutExistingBranch = explicitReuse.checkoutExistingBranch
    selectedReuseBranchName = branchName
  }
  const pathIsAvailable = async (): Promise<boolean> => {
    worktreePath = ensurePathWithinWorkspace(
      computeWorktreePath(effectiveSanitizedName, args.repo.path, args.worktreePathSettings),
      args.workspaceRoot
    )
    // Orca owns the path until background removal settles, and while it is archived.
    return (
      !isWorktreePathReserved(args.store, args.repo, worktreePath) &&
      !(await runtimePathExists(worktreePath)) &&
      args.pathClaim.claim(worktreePath)
    )
  }
  let dropPrefix = false
  for (let suffix = 1, attempts = 0; attempts < WORKTREE_CREATE_MAX_SUFFIX_ATTEMPTS; suffix += 1) {
    if (exactName && suffix > 1) {
      throw exactNameTakenError(args.request.name)
    }
    ;({
      effectiveSanitizedName,
      effectiveRequestedName
    } = candidateNamesForSuffix(
      { shouldRetireGeneratedName, sanitizedName, requestedName: args.request.name },
      suffix,
      retiredNameRegistry?.exhaustedTiers
    ))
    if (isRetiredName?.(effectiveSanitizedName)) {
      continue
    }
    attempts += 1
    if (selectedReuseBranchName) {
      if (await pathIsAvailable()) {
        worktreePathResolved = true
        break
      }
      continue
    }
    branchName = await resolveCreateBranchName(
      args.repo.path,
      selectedExistingLocalBranchName ??
        (dropPrefix
          ? undefined
          : getBranchNameOverrideCandidate(args.request.branchNameOverride, suffix)),
      shouldRetireGeneratedName
        ? effectiveSanitizedName
        : getWorktreeCreateCandidate(branchSafeName, suffix),
      dropPrefix
        ? { ...args.settings, branchPrefix: 'none' as const }
        : args.settings,
      args.username,
      args.localWorktreeGitOptions
    )
    // F6: a prefix equal to an existing branch (base `wakii-dev` → `wakii-dev/<name>`) makes every
    // suffixed candidate D/F-blocked forever — drop the prefix once and derive bare names instead.
    // Exact mode keeps the requested hierarchy and refuses instead (never silently renames).
    if (
      !dropPrefix &&
      !exactName &&
      !selectedExistingLocalBranchName &&
      !checkoutExistingBranch &&
      (await isBranchNamespaceBlocked(args.repo.path, branchName, args.localWorktreeGitOptions))
    ) {
      dropPrefix = true
      // Re-derive from suffix 1: the bare name has its own collision space, unrelated to the
      // suffixed prefixed names already tried.
      suffix = 0
      continue
    }
    const tryExistingBranch = async (): Promise<boolean> => {
      checkoutExistingBranch = await canCheckoutExistingLocalBranch(
        args.repo.path,
        branchName,
        args.baseBranch,
        args.localWorktreeGitOptions
      )
      return checkoutExistingBranch
    }
    const preferExistingBranch = Boolean(
      args.request.branchNameOverride || selectedExistingLocalBranchName
    )
    const allowImplicitReuse = args.request.branchIntent !== 'create-new' && !exactName
    checkoutExistingBranch =
      allowImplicitReuse && preferExistingBranch && (await tryExistingBranch())
    branchConflictKind = exactName
      ? exactNameBranchConflict(
          await getBranchConflictKindStrict(
            args.repo.path,
            branchName,
            undefined,
            args.localWorktreeGitOptions
          ),
          branchName
        )
      : checkoutExistingBranch
        ? null
        : await getBranchConflictKind(
            args.repo.path,
            branchName,
            allowImplicitReuse ? args.baseBranch : undefined,
            args.localWorktreeGitOptions,
            allowImplicitReuse && !preferExistingBranch ? tryExistingBranch : undefined
          )
    if (checkoutExistingBranch && !selectedExistingLocalBranchName) {
      selectedExistingLocalBranchName = branchName
    }
    // A selected review may adopt its remote branch, but exact mode only creates a new one.
    const allowedPushTargetRemoteConflict =
      !exactName &&
      branchConflictKind &&
      isAllowedPushTargetRemoteConflict(branchConflictKind, branchName, args.request)
    let selectedReviewConflictMatched = false
    if (branchConflictKind) {
      if (allowedPushTargetRemoteConflict) {
        let existingPR: Awaited<ReturnType<typeof getPRForBranch>> | null = null
        const selectedReview = getSelectedReviewBranch(args.request)
        if (selectedReview?.provider === 'github') {
          try {
            existingPR = await getLocalGitHubPrForBranch(
              args.repo.path,
              branchName,
              args.localWorktreeGitOptions
            )
          } catch {}
          if (isMatchingSelectedGitHubPr(existingPR, args.request, branchName)) {
            branchConflictKind = null
            selectedReviewConflictMatched = true
          }
        } else if (selectedReview) {
          const review = await getSelectedHostedReviewForBranch(
            args.repo,
            branchName,
            args.request,
            args.hostedReviewExecutionContext
          ).catch(() => null)
          if (review?.matchesSelected) {
            branchConflictKind = null
            selectedReviewConflictMatched = true
          }
        }
      }
      if (branchConflictKind) {
        continue
      }
    }
    if (!checkoutExistingBranch && !selectedReviewConflictMatched) {
      let existingPR: Awaited<ReturnType<typeof getPRForBranch>> | null = null
      try {
        existingPR = await getLocalGitHubPrForBranch(
          args.repo.path,
          branchName,
          args.localWorktreeGitOptions
        )
      } catch {}
      if (existingPR && !isMatchingSelectedGitHubPr(existingPR, args.request, branchName)) {
        continue
      }
    }
    if (await pathIsAvailable()) {
      worktreePathResolved = true
      break
    }
  }
  if (!worktreePathResolved) {
    if (branchConflictKind) {
      throw new WorktreeCreateCollisionError(
        `Branch "${branchName}" already exists ${branchConflictKind === 'local' ? 'locally' : 'on a remote'}.`
      )
    }
    throw new Error(
      `Could not find an available worktree path for "${sanitizedName}". Pick a different worktree name.`
    )
  }
  const displayNameRequest = resolveWorktreeCreateDisplayNameRequest(
    args.request.displayName,
    args.request.displayNameKind,
    args.request.name,
    args.request.cliProvenance?.kind === 'created-by-cli',
    args.request.nameWasGenerated === true
  )
  return {
    effectiveRequestedName,
    requestedDisplayName: displayNameRequest.value,
    displayNameKind: displayNameRequest.kind,
    effectiveSanitizedName,
    branchName,
    checkoutExistingBranch,
    worktreePath
  }
}
