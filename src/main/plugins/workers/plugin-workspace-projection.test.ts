import { describe, expect, it } from 'vitest'
import { projectPluginWorkspaceContext } from './host-api/plugin-workspace-projection'
import { pluginWorkspaceContextSchema } from '../../../shared/plugins/workers/plugin-host-api'

describe('projectPluginWorkspaceContext', () => {
  it('projects the focused workspace so plugins can follow it (the projected context never carries the raw path)', () => {
    const context = projectPluginWorkspaceContext(
      {
        worktreeId: 'repo::/w/main',
        branch: 'feat/x',
        displayName: 'Main'
      },
      [{ id: 't1' }]
    )
    expect(context).toMatchObject({
      branch: 'feat/x',
      displayName: 'Main',
      terminals: [{ id: 't1' }]
    })
    expect(context!.path).toBeUndefined()
  })

  it('omits path entirely instead of projecting an empty string', () => {
    const context = projectPluginWorkspaceContext(
      { worktreeId: 'repo::/w/main', branch: 'main', displayName: 'Main' },
      []
    )
    expect(context).not.toBeNull()
    expect(context!.path).toBeUndefined()
  })

  it('clamps an over-long branch to the published label cap', () => {
    const longBranch = '/'.repeat(2000)
    const context = projectPluginWorkspaceContext(
      { worktreeId: 'repo::/w/main', branch: longBranch, displayName: 'Main' },
      []
    )
    expect(context!.branch).toBe(longBranch.slice(0, 512))
  })
})

describe('pluginWorkspaceContextSchema', () => {
  it('accepts a context that carries the worktree path (HOI-59)', () => {
    const parsed = pluginWorkspaceContextSchema.parse({
      branch: 'main',
      displayName: 'Main',
      path: '/w/main',
      terminals: []
    })
    expect(parsed!.path).toBe('/w/main')
  })

  it('still accepts contexts without a path (frozen-within-major additive rule)', () => {
    const parsed = pluginWorkspaceContextSchema.parse({
      branch: 'main',
      displayName: 'Main',
      terminals: []
    })
    expect(parsed!.path).toBeUndefined()
  })
})
