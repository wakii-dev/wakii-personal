import { describe, expect, it } from 'vitest'
import { projectPluginWorkspaceContext } from './host-api/plugin-workspace-projection'
import { pluginWorkspaceContextSchema } from '../../../shared/plugins/workers/plugin-host-api'

describe('projectPluginWorkspaceContext', () => {
  it('projects the worktree path so plugins can follow the focused workspace', () => {
    const context = projectPluginWorkspaceContext(
      {
        worktreeId: 'repo::/w/main',
        path: '/home/user/orca/workspaces/main/repo',
        branch: 'feat/x',
        displayName: 'Main'
      },
      [{ id: 't1' }]
    )
    expect(context).toMatchObject({
      path: '/home/user/orca/workspaces/main/repo',
      branch: 'feat/x',
      displayName: 'Main',
      terminals: [{ id: 't1' }]
    })
  })

  it('omits path when the context has none instead of projecting an empty string', () => {
    const context = projectPluginWorkspaceContext(
      { worktreeId: 'repo::/w/main', path: '', branch: 'main', displayName: 'Main' },
      []
    )
    expect(context).not.toBeNull()
    expect(context!.path).toBeUndefined()
  })

  it('clamps an over-long path to the published label cap', () => {
    const longPath = '/'.repeat(2000)
    const context = projectPluginWorkspaceContext(
      { worktreeId: 'repo::/w/main', path: longPath, branch: 'main', displayName: 'Main' },
      []
    )
    expect(context!.path).toBe(longPath.slice(0, 512))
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
