import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { suggestRepoMonogram } from '../../../../shared/repository/appearance/repo-monogram'
import { createInitialHomeWorkspaceState } from './initial-home-workspace'

describe('createInitialHomeWorkspaceState', () => {
  it('names the home project like any locally added project, so its monogram has letters', () => {
    const state = createInitialHomeWorkspaceState({
      repos: [],
      projects: [],
      projectHostSetups: [],
      workspaceSession: {}
    } as never)
    const home = state.repos[0]!
    expect(home.displayName).toBe(basename(home.path))
    expect(home.displayName).toMatch(/^[\p{L}\p{N}]/u)
    // The old `~` name had no letters, so the project mark degraded to `?`.
    expect(suggestRepoMonogram(home.displayName)).not.toBe('?')
    expect(state.workspaceSession.activeRepoId).toBe(home.id)
  })
})
