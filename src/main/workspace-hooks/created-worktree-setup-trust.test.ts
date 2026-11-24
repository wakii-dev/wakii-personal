import { describe, expect, it } from 'vitest'
import type { RepoHookSettings } from '../../shared/workspace-setup/orca-yaml-hook-types'
import {
  checkCreatedWorktreeSetupTrust,
  folderSharedSetupLacksApproval,
  hashOrcaHookTrustContent
} from './created-worktree-setup-trust'
import type { WorkspaceHookOwner } from '../../shared/workspace-setup/hooks/workspace-hook-owner'

function repoWith(partial: Partial<WorkspaceHookOwner>): WorkspaceHookOwner {
  return {
    id: 'repo-1',
    path: '/tmp/repo-1',
    displayName: 'repo-1',
    kind: 'git',
    connectionId: null,
    ...partial
  }
}

function settings(partial: Partial<RepoHookSettings>): RepoHookSettings {
  return { mode: 'override', scripts: { setup: '', archive: '' }, ...partial }
}

describe('trust của script kế thừa từ group (re-prompt lần đầu per project)', () => {
  const groupScript = 'group-bootstrap'
  const groupHash = hashOrcaHookTrustContent(groupScript)

  it('group script không có approval → cần prompt (lacksApproval true)', () => {
    const repo = repoWith({
      groupHookSettings: settings({ scripts: { setup: groupScript, archive: '' } })
    })
    expect(folderSharedSetupLacksApproval(repo, null, 'inherit', {})).toBe(true)
  })

  it('group script + approval khớp hash → chạy (không mismatch)', () => {
    const repo = repoWith({
      groupHookSettings: settings({ scripts: { setup: groupScript, archive: '' } })
    })
    expect(
      checkCreatedWorktreeSetupTrust(repo, null, 'inherit', { approvedSetupHash: groupHash })
    ).toBeUndefined()
  })

  it('group script + approval lệch hash → mismatch với nội dung group script', () => {
    const repo = repoWith({
      groupHookSettings: settings({ scripts: { setup: groupScript, archive: '' } })
    })
    const mismatch = checkCreatedWorktreeSetupTrust(repo, null, 'inherit', {
      approvedSetupHash: hashOrcaHookTrustContent('other')
    })
    expect(mismatch?.scriptContent).toBe(groupScript)
  })

  it('script riêng của repo (local) vẫn bỏ qua trust như cũ', () => {
    const repo = repoWith({
      hookSettings: settings({ scripts: { setup: 'mine', archive: '' } }),
      groupHookSettings: settings({ scripts: { setup: groupScript, archive: '' } })
    })
    expect(checkCreatedWorktreeSetupTrust(repo, null, 'inherit', {})).toBeUndefined()
    expect(folderSharedSetupLacksApproval(repo, null, 'inherit', {})).toBe(false)
  })

  it('yaml setup vẫn dùng trust content yaml như cũ; yaml đè group', () => {
    const yamlHooks = { scripts: { setup: 'yaml-setup' } }
    const repo = repoWith({
      groupHookSettings: settings({ scripts: { setup: groupScript, archive: '' } })
    })
    const mismatch = checkCreatedWorktreeSetupTrust(repo, yamlHooks, 'inherit', {
      approvedSetupHash: hashOrcaHookTrustContent('other')
    })
    expect(mismatch?.scriptContent).toBe('yaml-setup')
  })
})
