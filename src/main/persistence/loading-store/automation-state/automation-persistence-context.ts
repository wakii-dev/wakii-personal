import type { ProfilePreferences } from '../profile-preferences/profile-preferences'
import { getWorktreePathBasenameFromId } from '../../../../shared/worktree/id'
import { normalizeAutomationRunWorkspaceDisplayName } from '../../scheduling-automations/automation-context-migration'
import type { AutomationDefinitionOperations } from '../../scheduling-automations/automation-definition-operations'
import type { AutomationRunOperations } from '../../scheduling-automations/automation-run-operations'
import type { WriteFlushBarrierOperations } from '../profile-writing/write-flush-barriers'
import type { StoreRuntimeState } from '../store-runtime-state'
import type { AutomationPersistence } from './automation-persistence'

// The runtime slice the upstream AutomationPersistence carries; declared here because the
// class keeps it private.
type AutomationPersistenceRuntime = Pick<
  StoreRuntimeState,
  | 'automationListProjectionCache'
  | 'automationRunsChanges'
  | 'dirtyProfileStateDomains'
  | 'state'
  | 'storageAuthority'
>

export const automationPersistenceContext = Symbol('AutomationPersistence')

export type AutomationPersistenceContext = {
  runtime: AutomationPersistenceRuntime
  flushBarriers: WriteFlushBarrierOperations
  preferences: ProfilePreferences
}

export function getAutomationRunWorkspaceDisplayName(
  owner: AutomationPersistence,
  workspaceId: string | null | undefined
): string | null {
  if (!workspaceId) {
    return null
  }
  return normalizeAutomationRunWorkspaceDisplayName(
    owner[automationPersistenceContext].runtime.state.worktreeMeta[workspaceId]?.displayName ??
      getWorktreePathBasenameFromId(workspaceId)
  )
}

export function getAutomationDefinitionOperations(
  owner: AutomationPersistence
): AutomationDefinitionOperations {
  return {
    state: owner[automationPersistenceContext].runtime.state,
    storageAuthority: owner[automationPersistenceContext].runtime.storageAuthority,
    flush: () => {
      markAutomationDefinitionDomain(owner)
      owner[automationPersistenceContext].flushBarriers.flush()
    },
    recordCreated: () =>
      owner[automationPersistenceContext].preferences.recordFeatureInteraction(
        'automation-created'
      ),
    recordAutomationRunsDelta: (delta, prev, next) => {
      owner[automationPersistenceContext].runtime.automationRunsChanges.recordDeltaOrReplace(
        delta,
        prev,
        next
      )
    }
  }
}

export function getAutomationRunOperations(owner: AutomationPersistence): AutomationRunOperations {
  return {
    state: owner[automationPersistenceContext].runtime.state,
    flush: () => {
      markAutomationDomains(owner)
      owner[automationPersistenceContext].flushBarriers.flush()
    },
    recordAutomationRunsDelta: (delta, prev, next) => {
      owner[automationPersistenceContext].runtime.automationRunsChanges.recordDeltaOrReplace(
        delta,
        prev,
        next
      )
    },
    recordManualRun: () =>
      owner[automationPersistenceContext].preferences.recordFeatureInteraction('automation-run'),
    getWorkspaceDisplayName: (workspaceId) =>
      getAutomationRunWorkspaceDisplayName(owner, workspaceId)
  }
}

function markAutomationDomains(owner: AutomationPersistence): void {
  const dirtyDomains = owner[automationPersistenceContext].runtime.dirtyProfileStateDomains
  if (dirtyDomains !== null) {
    dirtyDomains.add('automations')
    dirtyDomains.add('automationRuns')
  }
}

export function markAutomationDefinitionDomain(owner: AutomationPersistence): void {
  owner[automationPersistenceContext].runtime.dirtyProfileStateDomains?.add('automations')
}
