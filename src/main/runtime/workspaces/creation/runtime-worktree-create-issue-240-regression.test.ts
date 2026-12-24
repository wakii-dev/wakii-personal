import { mkdtemp, realpath } from 'node:fs/promises'

import { tmpdir } from 'node:os'

import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { CreateWorktreeArgs } from '../../../../shared/worktree/create-types'
import { removeTempDirs } from '../../../../shared/testing/remove-temp-dirs.test-support'
import { gitExecFileAsync } from '../../../git/command-runner/git-exec-file'
import { openWorktreeCreatePathClaim } from '../../../workspaces/creation/worktree-create-in-flight'
import { RuntimeRemoteFetchController } from '../../repositories/runtime-remote-fetch-controller'
import { resolveRuntimeLocalWorktreeCreateCandidate } from './runtime-local-worktree-create-candidate'

/**
 * Regression #240: repo có integration branch `wakii-dev` trùng branchPrefix →
 * `worktree create` cho tên mới (`wakii-dev/<name>`) bị BranchNamespaceConflict
 * vĩnh viễn. Candidate pipeline phải flatten/drop prefix và tạo được worktree
 * thay vì từ chối mọi candidate.
 */

const roots: string[] = []
afterEach(async () => {
  await removeTempDirs(roots.splice(0))
})

async function git(cwd: string, ...argv: string[]): Promise<string> {
  return (await gitExecFileAsync(argv, { cwd })).stdout.trim()
}

async function fixture(): Promise<{
  repoPath: string
  candidate: (
    request: Partial<CreateWorktreeArgs>
  ) => Promise<Awaited<ReturnType<typeof resolveRuntimeLocalWorktreeCreateCandidate>>>
}> {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'orca-issue-240-')))
  roots.push(root)
  await git(root, 'init', '--quiet', 'repo')
  const repoPath = join(root, 'repo')
  await git(repoPath, 'symbolic-ref', 'HEAD', 'refs/heads/main')
  await git(repoPath, 'config', 'user.name', 'Issue 240 Test')
  await git(repoPath, 'config', 'user.email', 'test@example.com')
  await git(repoPath, 'config', 'core.hooksPath', join(root, 'no-hooks'))
  await git(repoPath, 'commit', '--quiet', '--allow-empty', '-m', 'base')
  // Integration branch trùng prefix — nguyên nhân #240.
  await git(repoPath, 'branch', 'wakii-dev')
  const base = 'refs/heads/main'
  const initialTip = await git(repoPath, 'rev-parse', 'HEAD')
  await git(repoPath, 'remote', 'add', 'origin', repoPath)
  await git(repoPath, 'update-ref', 'refs/remotes/origin/wakii-dev', initialTip)
  const remoteTrackingBase = await new RuntimeRemoteFetchController().resolveRemoteTrackingBase(
    repoPath,
    'refs/remotes/origin/wakii-dev'
  )
  const repo: Repo = { id: 'repo', path: repoPath, displayName: 'Repo', badgeColor: '', addedAt: 0 }
  const workspaceRoot = join(root, 'workspaces')
  const settings = {
    workspaceDir: workspaceRoot,
    nestWorkspaces: false,
    branchPrefix: 'custom' as const,
    branchPrefixCustom: 'wakii-dev'
  }
  const candidate = async (request: Partial<CreateWorktreeArgs>) => {
    const pathClaim = openWorktreeCreatePathClaim()
    try {
      return await resolveRuntimeLocalWorktreeCreateCandidate({
        request: {
          repoSelector: repo.id,
          name: 'fix new child',
          baseBranch: base,
          branchIntent: 'create-new',
          ...request
        },
        repo,
        settings,
        worktreePathSettings: settings,
        workspaceRoot,
        username: '',
        baseBranch: base,
        remoteTrackingBase,
        localWorktreeGitOptions: {},
        pathClaim
      })
    } finally {
      pathClaim.release()
    }
  }
  return { repoPath, candidate }
}

describe('issue #240 — prefix branch blocks derived names', () => {
  it('resolves a create-new candidate to a non-conflicting branch when the prefix branch exists', async () => {
    const { candidate } = await fixture()
    const picked = await candidate({})
    // Không được nằm dưới namespace bị chiếm `wakii-dev/` — Git từ chối mọi
    // ref con khi `refs/heads/wakii-dev` tồn tại (D/F conflict).
    expect(picked.branchName.startsWith('wakii-dev/')).toBe(false)
    expect(picked.branchName).toContain('fix-new-child')
    expect(picked.checkoutExistingBranch).toBe(false)
  })

  it('still refuses an explicit create-exact name inside the blocked namespace', async () => {
    const { candidate } = await fixture()
    await expect(
      candidate({
        name: 'blocked',
        branchNameOverride: 'wakii-dev/blocked',
        branchIntent: 'create-exact'
      })
    ).rejects.toThrow(/blocked by existing branch/)
  })
})
