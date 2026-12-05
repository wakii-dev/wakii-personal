import { homedir } from 'node:os'
import { createInitialFolderWorkspaceState } from '../../../../shared/folder-workspaces/initial-folder-workspace-state'
import type { PersistedState } from '../../../../shared/orca-profiles/persisted-state-types'
import { getRepoName } from '../../../git/repositories/repository-name'
import { createLocalProjectRecord } from '../../../workspaces/catalog/local-project-record'

export function createInitialHomeWorkspaceState(state: PersistedState): PersistedState {
  const homePath = homedir()
  // A `~` name has no letters, so the project monogram falls back to `?`; the basename reads like
  // any other locally added project.
  const home = createLocalProjectRecord({
    path: homePath,
    kind: 'folder',
    displayName: getRepoName(homePath)
  })
  return createInitialFolderWorkspaceState(state, home)
}
