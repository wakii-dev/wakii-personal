import { beforeEach, describe, expect, it } from 'vitest'

import { OrchestrationDb } from '../../../../orchestration/db/orchestration-db'
import { projectWorkerFleet } from './fleet/worker-list-projection'

const NOW = Date.parse('2026-11-14T12:00:00.000Z')

/** worker-list must expose each worker's name and hire time for the watchdog's silent-worker rule. */
describe('worker-list name and hiredAt projection', () => {
  let db: OrchestrationDb
  beforeEach(() => {
    db = new OrchestrationDb(':memory:')
  })

  function seedDispatch(startOptions: Record<string, unknown>): string {
    const run = db.createRun({
      objective: 'watchdog identity run',
      coordinatorHandle: 'term_coord',
      coordinatorPaneKey: 'tab_name:cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    })
    const task = db.createTask({ runId: run.id, spec: 'watchdog identity' })
    const { dispatch } = db.createStartingWorkerDispatch({
      taskId: task.id,
      startOptions,
      creator: { kind: 'system' },
      maxDepth: 9
    })
    return dispatch.id
  }

  function project(dispatchId: string) {
    const rows = db.listWorkerTerminalResources({ dispatchIds: [dispatchId], limit: 1 })
    return projectWorkerFleet({
      rows,
      attentionFacts: db.getWorkerAttentionFactsForDispatches([dispatchId], NOW),
      statuses: [],
      limit: 1,
      now: NOW
    }).workers[0]!
  }

  it('surfaces the worker-start name and the hire time for a named worker', () => {
    const dispatchId = seedDispatch({ name: 'smith-x', worktree: 'path:/tmp/wt' })
    const worker = project(dispatchId)

    expect(worker.name).toBe('smith-x')
    expect(worker.hiredAt).toEqual(rowsCreatedAt(db, dispatchId))
  })

  it('returns an explicit null name for a worker started without --name, keeping hiredAt', () => {
    const dispatchId = seedDispatch({})
    const worker = project(dispatchId)

    expect(worker.name).toBeNull()
    expect(worker.hiredAt).toEqual(rowsCreatedAt(db, dispatchId))
  })

  function rowsCreatedAt(database: OrchestrationDb, dispatchId: string): string {
    const rows = database.listWorkerTerminalResources({ dispatchIds: [dispatchId], limit: 1 })
    return rows[0]!.createdAt
  }
})
