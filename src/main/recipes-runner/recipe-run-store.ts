import { DatabaseSync } from 'node:sqlite'

// R2.0 (design §7): 3 bảng riêng của runner trong team-chat.db — recipe_runs,
// recipe_step_runs (checkpoint sau mỗi step settled, crash resume bỏ qua step
// done) và recipe_charters (map vai → seat theo room, design §4). Bảng của kit
// không đụng; WAL + busy_timeout như kit để chung sống với python writer.

export type RecipeRunStatus = 'running' | 'done' | 'blocked' | 'failed'
export type RecipeStepRunStatus = 'done' | 'failed'

export type RecipeRunRow = {
  runId: string
  recipeId: string
  contentHash: string
  manifestJson: string
  inputsJson: string
  room: string
  status: RecipeRunStatus
  reason: string | null
  finishedAt: number | null
}

export type RecipeStepRunRow = {
  runId: string
  stepId: string
  iteration: number
  status: RecipeStepRunStatus
  dispatchId: string | null
  output: string | null
  settledAt: number
}

export type RecipeCharterRow = { room: string; role: string; seats: string[]; updatedAt: number }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS recipe_runs (
  run_id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  inputs_json TEXT NOT NULL,
  room TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','done','blocked','failed')),
  reason TEXT,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS recipe_step_runs (
  run_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  iteration INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done','failed')),
  dispatch_id TEXT,
  output TEXT,
  settled_at INTEGER NOT NULL,
  PRIMARY KEY (run_id, step_id, iteration)
);
CREATE TABLE IF NOT EXISTS recipe_charters (
  room TEXT NOT NULL,
  role TEXT NOT NULL,
  seats_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (room, role)
);
`

function toRunRow(row: Record<string, unknown>): RecipeRunRow {
  return {
    runId: row.run_id as string,
    recipeId: row.recipe_id as string,
    contentHash: row.content_hash as string,
    manifestJson: row.manifest_json as string,
    inputsJson: row.inputs_json as string,
    room: row.room as string,
    status: row.status as RecipeRunStatus,
    reason: (row.reason as string | null) ?? null,
    finishedAt: (row.finished_at as number | null) ?? null
  }
}

function toStepRow(row: Record<string, unknown>): RecipeStepRunRow {
  return {
    runId: row.run_id as string,
    stepId: row.step_id as string,
    iteration: row.iteration as number,
    status: row.status as RecipeStepRunStatus,
    dispatchId: (row.dispatch_id as string | null) ?? null,
    output: (row.output as string | null) ?? null,
    settledAt: row.settled_at as number
  }
}

function toCharterRow(row: Record<string, unknown>): RecipeCharterRow {
  return {
    room: row.room as string,
    role: row.role as string,
    seats: JSON.parse(row.seats_json as string) as string[],
    updatedAt: row.updated_at as number
  }
}

export function createRecipeRunStore(
  dbPath: string,
  { now = Date.now }: { now?: () => number } = {}
) {
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)

  const insertRun = db.prepare(
    "INSERT INTO recipe_runs (run_id, recipe_id, content_hash, manifest_json, inputs_json, room, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'running', ?)"
  )
  const selectRun = db.prepare('SELECT * FROM recipe_runs WHERE run_id = ?')
  const updateRunFinished = db.prepare(
    "UPDATE recipe_runs SET status = ?, reason = ?, finished_at = ? WHERE run_id = ? AND status = 'running'"
  )
  const upsertStep = db.prepare(
    `INSERT INTO recipe_step_runs (run_id, step_id, iteration, status, dispatch_id, output, settled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (run_id, step_id, iteration) DO UPDATE SET
       status = excluded.status, dispatch_id = excluded.dispatch_id,
       output = excluded.output, settled_at = excluded.settled_at`
  )
  const selectDoneSteps = db.prepare(
    "SELECT * FROM recipe_step_runs WHERE run_id = ? AND status = 'done' ORDER BY settled_at, step_id"
  )
  const upsertCharter = db.prepare(
    `INSERT INTO recipe_charters (room, role, seats_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (room, role) DO UPDATE SET seats_json = excluded.seats_json, updated_at = excluded.updated_at`
  )
  const selectCharter = db.prepare('SELECT * FROM recipe_charters WHERE room = ? AND role = ?')
  const selectRoomCharter = db.prepare('SELECT * FROM recipe_charters WHERE room = ? ORDER BY role')

  return Object.freeze({
    close(): void {
      db.close()
    },

    createRun(args: {
      runId: string
      recipeId: string
      contentHash: string
      manifestJson: string
      inputsJson: string
      room: string
    }): void {
      if (selectRun.get(args.runId) !== undefined) {
        throw new Error(`Recipe run "${args.runId}" already exists — re-run cùng runId bị từ chối`)
      }
      insertRun.run(
        args.runId,
        args.recipeId,
        args.contentHash,
        args.manifestJson,
        args.inputsJson,
        args.room,
        now()
      )
    },

    getRun(runId: string): RecipeRunRow | undefined {
      const row = selectRun.get(runId)
      return row === undefined ? undefined : toRunRow(row as Record<string, unknown>)
    },

    /** Chỉ chạy-running mới được kết thúc; gọi lại trên run đã kết thúc là lỗi logic của engine. */
    finishRun(runId: string, status: Exclude<RecipeRunStatus, 'running'>, reason?: string): void {
      const changes = updateRunFinished.run(status, reason ?? null, now(), runId).changes
      if (changes !== 1) {
        throw new Error(`recipe run "${runId}" is not running (finishRun)`)
      }
    },

    checkpointStep(args: {
      runId: string
      stepId: string
      iteration: number
      status: RecipeStepRunStatus
      dispatchId?: string
      output?: string
    }): void {
      upsertStep.run(
        args.runId,
        args.stepId,
        args.iteration,
        args.status,
        args.dispatchId ?? null,
        args.output ?? null,
        now()
      )
    },

    listDoneSteps(runId: string): RecipeStepRunRow[] {
      return (selectDoneSteps.all(runId) as Record<string, unknown>[]).map(toStepRow)
    },

    setCharter(args: { room: string; role: string; seats: string[] }): void {
      upsertCharter.run(args.room, args.role, JSON.stringify(args.seats), now())
    },

    getCharter(room: string, role: string): RecipeCharterRow | undefined {
      const row = selectCharter.get(room, role)
      return row === undefined ? undefined : toCharterRow(row as Record<string, unknown>)
    },

    listCharterSeats(room: string): RecipeCharterRow[] {
      return (selectRoomCharter.all(room) as Record<string, unknown>[]).map(toCharterRow)
    }
  })
}

export type RecipeRunStore = ReturnType<typeof createRecipeRunStore>
