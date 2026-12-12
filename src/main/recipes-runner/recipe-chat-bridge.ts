import { DatabaseSync } from 'node:sqlite'
import type { RecipeRunStatus, RecipeStepRunStatus } from './recipe-run-store'

// R2.1a (plan 2026-12-12): lớp đọc thuần cho chat UI của Orca — bridge main
// poll các bảng recipe trong team-chat.db và dựng view tối giản cho bot item
// của captain. Runner vẫn là nguồn sự thật (Quyết định 7); UI chỉ trình bày.

export type RecipeRunStepView = {
  stepId: string
  iteration: number
  status: RecipeStepRunStatus
  dispatchId: string | null
  output: string | null
  settledAt: number
}

export type RecipeRunGateView = { id: string; status: string; prompt: string | null }

export type RecipeRunView = {
  runId: string
  recipeId: string
  room: string
  status: RecipeRunStatus
  reason: string | null
  steps: RecipeRunStepView[]
  pendingGate: RecipeRunGateView | null
}

const MAX_RUNS = 50

export function readRecipeRunViews(dbPath: string, room?: string): RecipeRunView[] {
  let db: DatabaseSync
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
  } catch {
    return []
  }
  db.exec('PRAGMA busy_timeout = 5000;')
  try {
    const runs = db
      .prepare(
        room === undefined
          ? 'SELECT run_id, recipe_id, room, status, reason FROM recipe_runs ORDER BY created_at DESC LIMIT ?'
          : 'SELECT run_id, recipe_id, room, status, reason FROM recipe_runs WHERE room = ? ORDER BY created_at DESC LIMIT ?'
      )
      .all(...(room === undefined ? [MAX_RUNS] : [room, MAX_RUNS])) as Record<string, unknown>[]
    return runs.map((row) => {
      const runId = row.run_id as string
      const runRoom = row.room as string
      const steps = db
        .prepare(
          'SELECT step_id, iteration, status, dispatch_id, output, settled_at FROM recipe_step_runs WHERE run_id = ? ORDER BY settled_at, step_id'
        )
        .all(runId) as Record<string, unknown>[]
      const gate = db
        .prepare(
          "SELECT id, status, plan FROM gates WHERE room = ? AND kind = 'plan' AND status = 'pending' AND id LIKE ? ORDER BY created_at DESC LIMIT 1"
        )
        .all(runRoom, `recipe:${runId}:%`) as Record<string, unknown>[]
      return {
        runId,
        recipeId: row.recipe_id as string,
        room: runRoom,
        status: row.status as RecipeRunStatus,
        reason: (row.reason as string | null) ?? null,
        steps: steps.map((step) => ({
          stepId: step.step_id as string,
          iteration: step.iteration as number,
          status: step.status as RecipeStepRunStatus,
          dispatchId: (step.dispatch_id as string | null) ?? null,
          output: (step.output as string | null) ?? null,
          settledAt: step.settled_at as number
        })),
        // Run đã kết thúc mà gate row còn pending = mồ côi (resolve qua marker
        // không cập nhật được DB) — không hiện để đánh lừa UI.
        pendingGate:
          gate[0] === undefined || (row.status !== 'running' && row.status !== 'blocked')
            ? null
            : {
                id: gate[0].id as string,
                status: gate[0].status as string,
                prompt: (gate[0].plan as string | null) ?? null
              }
      }
    })
  } catch {
    // DB chưa có bảng recipe (bản cũ) — chưa có run nào để trình bày.
    return []
  } finally {
    db.close()
  }
}
