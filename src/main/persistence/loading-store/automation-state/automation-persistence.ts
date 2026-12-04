import { AutomationEnablementTransitions } from './automation-enablement-transitions'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { HostWorktreeTarget } from '../../../../shared/worktree/host-qualified-identity'
import type {
  Automation,
  AutomationCreateInput,
  AutomationUpdateInput
} from '../../../../shared/automations/automation-definition'
import type {
  AutomationDispatchResult,
  AutomationRun
} from '../../../../shared/automations/history/automation-run'
import type {
  AutomationCapturedHostIssue,
  AutomationChangeSelector,
  AutomationListParams,
  AutomationListResult
} from '../../../../shared/automations/ownership/automation-list-scope'
import type {
  AutomationDestination,
  AutomationOwnerFenceOperation,
  AutomationOwnerPrecondition,
  AutomationUpdatePreconditions
} from '../../../../shared/automations/ownership/automation-owner-precondition'
import type { WorkspaceRunContext } from '../../../../shared/work-items/task-source-context'
import type { AutomationRunEvent } from '../../../../shared/automation-event-triggers'
import {
  automationPersistenceContext,
  getAutomationDefinitionOperations,
  getAutomationRunOperations,
  markAutomationDefinitionDomain
} from './automation-persistence-context'
import type { AutomationPersistenceContext } from './automation-persistence-context'
import { stampLegacyAutomationRunContext as stampLegacyAutomationRunContextOperation } from '../../scheduling-automations/automation-context-migration'
import {
  createAutomation as createAutomationOperation,
  listAutomations as listAutomationsOperation,
  updateAutomation as updateAutomationOperation
} from '../../scheduling-automations/automation-definition-operations'
import { deleteAutomation as deleteAutomationOperation } from '../../scheduling-automations/automation-definition-removal'
import { foldAutomationEvent as foldAutomationEventOperation } from '../../scheduling-automations/automation-run-occurrence-folding'
import {
  updateAutomations as updateAutomationsOperation,
  type AutomationBatchUpdate,
  type AutomationBatchUpdateResult
} from '../../scheduling-automations/automation-definition-update'
import {
  createAutomationRun as createAutomationRunOperation,
  listAutomationRuns as listAutomationRunsOperation,
  listAutomationRunsByAutomation as listRunsByAutomationOperation,
  listAutomationRunsPage as listAutomationRunsOperationPage,
  recordRepeatedAutomationSkip as recordRepeatedAutomationSkipOperation,
  snapshotAutomationRunWorkspaceDisplayName as snapshotAutomationRunWorkspaceDisplayNameOperation,
  updateAutomationRun as updateAutomationRunOperation
} from '../../scheduling-automations/automation-run-operations'
import {
  advanceAutomationNextRun as advanceAutomationNextRunOperation,
  advanceAutomationNextRuns as advanceAutomationNextRunsOperation,
  disableAutomations as disableAutomationsOperation,
  getLatestAutomationOccurrence as getLatestAutomationOccurrenceOperation,
  getAutomationScheduleSpreadMs as getAutomationScheduleSpreadMsOperation
} from '../../scheduling-automations/automation-schedule-operations'
import {
  assertAutomationOwnerFence as assertAutomationOwnerFenceOperation,
  automationCapturedHostIssue as automationCapturedHostIssueOperation,
  automationChangeSelector as automationChangeSelectorOperation,
  automationOwnerPrecondition as automationOwnerPreconditionOperation,
  listAutomationsForScope as listAutomationsForScopeOperation
} from '../../scheduling-automations/automation-owner-projection'

import type { StoreRuntimeState } from '../store-runtime-state'
import type { WriteFlushBarrierOperations } from '../profile-writing/write-flush-barriers'
import type { ProfilePreferences } from '../profile-preferences/profile-preferences'

export type AutomationPersistenceRuntime = Pick<
  StoreRuntimeState,
  | 'automationListProjectionCache'
  | 'dirtyProfileStateDomains'
  | 'pendingAutomationRunsAfter'
  | 'state'
  | 'storageAuthority'
>

/** An operation's arguments after the operations it acts through. */
type ArgsAfterOperations<F> = F extends (operations: never, ...rest: infer R) => unknown ? R : never

const automationEnablement = Symbol('AutomationEnablement')

export class AutomationPersistence {
  readonly [automationPersistenceContext]: AutomationPersistenceContext
  readonly [automationEnablement] = new AutomationEnablementTransitions()

  constructor(
    runtime: AutomationPersistenceRuntime,
    flushBarriers: WriteFlushBarrierOperations,
    preferences: ProfilePreferences
  ) {
    this[automationPersistenceContext] = { runtime, flushBarriers, preferences }
  }

  listAutomations(): Automation[] {
    return listAutomationsOperation(this[automationPersistenceContext].runtime.state)
  }

  listAutomationsForScope(params?: AutomationListParams | null): AutomationListResult {
    const runtime = this[automationPersistenceContext].runtime
    const projection = listAutomationsForScopeOperation({
      state: runtime.state,
      storageAuthority: runtime.storageAuthority,
      automations: this.listAutomations(),
      params,
      cache: runtime.automationListProjectionCache
    })
    runtime.automationListProjectionCache = projection.cache
    return projection.result
  }

  automationOwnerPrecondition(id: string): AutomationOwnerPrecondition | null {
    const runtime = this[automationPersistenceContext].runtime
    return automationOwnerPreconditionOperation(runtime.state, runtime.storageAuthority, id)
  }

  automationChangeSelector(id: string): AutomationChangeSelector | null {
    const runtime = this[automationPersistenceContext].runtime
    return automationChangeSelectorOperation(runtime.state, runtime.storageAuthority, id)
  }

  automationCapturedHostIssue(automation: Automation): AutomationCapturedHostIssue | null {
    const runtime = this[automationPersistenceContext].runtime
    return automationCapturedHostIssueOperation(runtime.state, runtime.storageAuthority, automation)
  }

  assertAutomationOwnerFence(input: {
    id: string
    expectedOwner?: AutomationOwnerPrecondition
    operation: AutomationOwnerFenceOperation
  }): Automation {
    const runtime = this[automationPersistenceContext].runtime
    return assertAutomationOwnerFenceOperation({
      state: runtime.state,
      storageAuthority: runtime.storageAuthority,
      ...input
    })
  }

  listAutomationRuns(automationId?: string): AutomationRun[] {
    return listAutomationRunsOperation(
      this[automationPersistenceContext].runtime.state,
      automationId
    )
  }

  listAutomationRunsByAutomation(ids: readonly string[]): Map<string, AutomationRun[]> {
    return listRunsByAutomationOperation(this[automationPersistenceContext].runtime.state, ids)
  }

  listAutomationRunsPage(automationId?: string, limit?: number, cursor?: string) {
    return listAutomationRunsOperationPage(
      this[automationPersistenceContext].runtime.state,
      automationId,
      limit,
      cursor
    )
  }

  createAutomation(
    input: AutomationCreateInput,
    options?: { destination?: AutomationDestination; id?: string; resolvedRepo?: Repo }
  ): Automation {
    return createAutomationOperation(getAutomationDefinitionOperations(this), input, options)
  }

  updateAutomation(
    id: string,
    updates: AutomationUpdateInput,
    options?: AutomationUpdatePreconditions & { resolvedRepo?: Repo }
  ): Automation {
    return updateAutomationOperation(getAutomationDefinitionOperations(this), id, updates, options)
  }

  /** `updateAutomation` for many rows with one list write and one flush. */
  updateAutomations(batch: readonly AutomationBatchUpdate[]): AutomationBatchUpdateResult[] {
    const stored = this[automationPersistenceContext].runtime.state.automations ?? []
    return this[automationEnablement].trackMany(stored, () =>
      updateAutomationsOperation(getAutomationDefinitionOperations(this), batch)
    )
  }

  /** Changes when an update pauses or re-enables the automation, never on run bookkeeping. */
  automationEnablementRevision(id: string): number {
    return this[automationEnablement].revision(id)
  }

  stampLegacyAutomationRunContext(automationId: string, runContext: WorkspaceRunContext): boolean {
    return stampLegacyAutomationRunContextOperation(
      getAutomationDefinitionOperations(this),
      automationId,
      runContext
    )
  }

  deleteAutomation(id: string, options?: { expectedOwner?: AutomationOwnerPrecondition }): void {
    deleteAutomationOperation(getAutomationDefinitionOperations(this), id, options)
  }

  createAutomationRun(...args: ArgsAfterOperations<typeof createAutomationRunOperation>) {
    return createAutomationRunOperation(getAutomationRunOperations(this), ...args)
  }

  recordRepeatedAutomationSkip(
    ...args: ArgsAfterOperations<typeof recordRepeatedAutomationSkipOperation>
  ) {
    return recordRepeatedAutomationSkipOperation(getAutomationRunOperations(this), ...args)
  }

  foldAutomationEvent(automationId: string, event: AutomationRunEvent): AutomationRun | null {
    return foldAutomationEventOperation(getAutomationRunOperations(this), automationId, event)
  }

  updateAutomationRun(result: AutomationDispatchResult): AutomationRun {
    return updateAutomationRunOperation(getAutomationRunOperations(this), result)
  }

  snapshotAutomationRunWorkspaceDisplayName(
    target: HostWorktreeTarget,
    displayName: string
  ): number {
    return snapshotAutomationRunWorkspaceDisplayNameOperation(
      getAutomationRunOperations(this),
      target,
      displayName
    )
  }

  advanceAutomationNextRun(id: string, now = Date.now()): Automation {
    return advanceAutomationNextRunOperation(
      this[automationPersistenceContext].runtime.state,
      () => {
        markAutomationDefinitionDomain(this)
        this[automationPersistenceContext].flushBarriers.flush()
      },
      id,
      this[automationPersistenceContext].runtime.storageAuthority,
      now
    )
  }

  advanceAutomationNextRuns(ids: ReadonlySet<string>, now = Date.now()): number {
    return advanceAutomationNextRunsOperation(
      this[automationPersistenceContext].runtime.state,
      () => {
        markAutomationDefinitionDomain(this)
        this[automationPersistenceContext].flushBarriers.flush()
      },
      ids,
      this[automationPersistenceContext].runtime.storageAuthority,
      now
    )
  }

  disableAutomations(ids: ReadonlySet<string>): number {
    return disableAutomationsOperation(
      this[automationPersistenceContext].runtime.state,
      () => {
        markAutomationDefinitionDomain(this)
        this[automationPersistenceContext].flushBarriers.flush()
      },
      ids
    )
  }

  getLatestAutomationOccurrence(automation: Automation, now = Date.now()): number | null {
    return getLatestAutomationOccurrenceOperation(
      automation,
      this[automationPersistenceContext].runtime.storageAuthority,
      now
    )
  }
  getAutomationScheduleSpreadMs(automation: Automation, occurrence: number): number {
    const { storageAuthority } = this[automationPersistenceContext].runtime
    return getAutomationScheduleSpreadMsOperation(automation, storageAuthority, occurrence)
  }

}
