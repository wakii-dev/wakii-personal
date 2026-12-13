import { DatabaseSync } from 'node:sqlite'
import type {
  RecipeCardStep,
  RecipeLifecycleStatus,
  RecipeRunCardView
} from '../../shared/recipes/recipe-wire'

// R2.1a — dựng RecipeRunCardView cho chat UI: run + steps (flatten manifest,
// overlay bước đã settle) + gate đang chờ + worktree room. Thuần đọc DB
// (WAL readOnly, chain path do caller cấp); runner CLI vẫn là nguồn sự thật.

const MAX_RUNS = 50
const OUTPUT_CLIP = 400
const TASK_CLIP = 200

type Row = Record<string, unknown>

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null
}

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function integer(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Giá trị status từ DB chỉ nhận các chữ runner ghi; lạ thì coi như failed. */
function lifecycleOf(value: unknown): RecipeLifecycleStatus {
  return value === 'running' || value === 'blocked' || value === 'done' ? value : 'failed'
}

type ManifestStep = {
  type?: unknown
  id?: unknown
  agentRef?: unknown
  authorityRef?: unknown
  steps?: unknown
}

type Manifest = { name?: unknown; steps?: unknown }

function firstLine(text: string, clip: number): string {
  const line = text.trim().split('\n')[0] ?? ''
  return line.length > clip ? `${line.slice(0, clip - 1)}…` : line
}

/** Task một dòng cho card: khoá quen trước, rồi giá trị string đầu tiên. */
function taskOfInputs(inputsJson: string | null): string | null {
  if (!inputsJson) {
    return null
  }
  let inputs: unknown
  try {
    inputs = JSON.parse(inputsJson)
  } catch {
    return null
  }
  if (!isRow(inputs)) {
    return null
  }
  const preferred = ['task', 'question', 'topic', 'goal'].find((key) => text(inputs[key])?.trim())
  const value = preferred
    ? inputs[preferred]
    : Object.values(inputs).find((each) => typeof each === 'string')
  const task = text(value)
  return task?.trim() ? firstLine(task, TASK_CLIP) : null
}

function manifestStepsOf(value: unknown): ManifestStep[] {
  return Array.isArray(value) ? value.filter(isRow) : []
}

/** Thứ tự bước hiển thị: lá theo chiều flatten của runner (sequence/parallel
// giữ thứ tự con; repeat/watch gộp vào con), nhóm không đứng thành hàng riêng. */
function flattenManifestSteps(nodes: readonly ManifestStep[], into: RecipeCardStep[]): void {
  for (const node of nodes) {
    const type = text(node.type)
    if (type === 'sequence' || type === 'parallel' || type === 'watch' || type === 'repeat') {
      flattenManifestSteps(manifestStepsOf(node.steps), into)
      continue
    }
    if (type === 'human_gate') {
      into.push({
        stepId: text(node.id) ?? '?',
        type: 'gate',
        agent: text(node.authorityRef) ?? 'owner',
        iteration: 1,
        status: 'pending',
        output: null
      })
      continue
    }
    if (type === 'step') {
      into.push({
        stepId: text(node.id) ?? '?',
        type: 'step',
        agent: text(node.agentRef) ?? '',
        iteration: 1,
        status: 'pending',
        output: null
      })
    }
  }
}

function parseManifest(manifestJson: string | null): Manifest {
  if (!manifestJson) {
    return {}
  }
  try {
    const parsed: unknown = JSON.parse(manifestJson)
    return isRow(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function queryRows(db: DatabaseSync, sql: string, ...params: (string | number)[]): Row[] {
  return db
    .prepare(sql)
    .all(...params)
    .filter(isRow)
}

function cardViewOfRun(db: DatabaseSync, row: Row): RecipeRunCardView | null {
  const runId = text(row.run_id)
  const room = text(row.room)
  if (!runId || !room) {
    return null
  }
  const runStatus = lifecycleOf(row.status)
  const manifest = parseManifest(text(row.manifest_json))
  const steps: RecipeCardStep[] = []
  flattenManifestSteps(manifestStepsOf(manifest.steps), steps)
  const settled = queryRows(
    db,
    'SELECT step_id, iteration, status, output FROM recipe_step_runs WHERE run_id = ? ORDER BY settled_at, step_id',
    runId
  )
  // Map (stepId, iteration) → settled; giữ thứ tự manifest, vòng lặp append sau.
  const settledMap = new Map<string, { status: string; output: string | null }>()
  for (const step of settled) {
    settledMap.set(`${text(step.step_id)}:${integer(step.iteration) ?? 1}`, {
      status: text(step.status) ?? 'done',
      output: text(step.output)
    })
  }
  // Gate của run này: stepId → trạng thái row (approved = đã qua).
  const gateRows = queryRows(
    db,
    'SELECT id, status, plan FROM gates WHERE id LIKE ?',
    `recipe:${runId}:%`
  )
  const gateStatusById = new Map<string, string>()
  for (const gateRow of gateRows) {
    const id = text(gateRow.id)
    if (id) {
      gateStatusById.set(id.slice(`recipe:${runId}:`.length), text(gateRow.status) ?? '')
    }
  }
  // Chỉ BƯỚC CHƯA QUA ĐẦU TIÊN giữ vai "running" (gate đã duyệt coi như đã
  // qua, không ngắt mốc; gate chưa mở là điểm dừng — sau đó mọi bước pending).
  let runningMarkUsed = false
  let settledSeen = 0
  for (const step of steps) {
    const key = `${step.stepId}:${step.iteration}`
    const hit = settledMap.get(key)
    if (hit) {
      settledSeen += 1
      step.status = hit.status === 'failed' ? 'failed' : 'done'
      step.output = hit.output ? firstLine(hit.output, OUTPUT_CLIP) : null
      settledMap.delete(key)
      continue
    }
    const atFrontier = !runningMarkUsed && settledSeen === settled.length
    if (step.type === 'gate') {
      const gateRowStatus = gateStatusById.get(step.stepId)
      if (gateRowStatus === 'approved') {
        step.status = 'done'
        continue
      }
      step.status = gateRowStatus === 'pending' && runStatus === 'blocked' ? 'awaiting' : 'pending'
    } else {
      step.status = atFrontier && runStatus === 'running' ? 'running' : 'pending'
    }
    runningMarkUsed = true
  }
  // Vòng repeat sau vòng 1: hiện thành các hàng thêm theo thứ tự settle.
  for (const [key, hit] of settledMap) {
    const [stepId, iteration] = key.split(':')
    const agent = steps.find((step) => step.stepId === stepId)?.agent ?? ''
    steps.push({
      stepId,
      type: 'step',
      agent,
      iteration: Number(iteration) || 1,
      status: hit.status === 'failed' ? 'failed' : 'done',
      output: hit.output ? firstLine(hit.output, OUTPUT_CLIP) : null
    })
  }
<<<<<<< HEAD
  const pendingGateRows =
    runStatus === 'running' || runStatus === 'blocked'
      ? queryRows(
          db,
          "SELECT id, plan FROM gates WHERE kind = 'plan' AND status = 'pending' AND id LIKE ? ORDER BY created_at DESC LIMIT 1",
          `recipe:${runId}:%`
        )
      : []
=======
  const pendingGateRows = queryRows(
    db,
    "SELECT id, plan FROM gates WHERE kind = 'plan' AND status = 'pending' AND id LIKE ? ORDER BY created_at DESC LIMIT 1",
    `recipe:${runId}:%`
  )
>>>>>>> features/embedded-recipe-r0
  const gateId = text(pendingGateRows[0]?.id)
  const worktreeRow = queryRows(db, 'SELECT worktree FROM rooms WHERE id = ?', room)[0]
  return {
    runId,
    recipeId: text(row.recipe_id) ?? '',
    recipeName: text(manifest.name) ?? text(row.recipe_id) ?? '',
    room,
    worktree: text(worktreeRow?.worktree),
    task: taskOfInputs(text(row.inputs_json)),
    status: runStatus,
    reason: text(row.reason),
    startedAt: integer(row.created_at) ?? 0,
    finishedAt: integer(row.finished_at),
    steps,
    gate:
      gateId !== null
        ? {
            id: gateId,
            stepId: gateId.slice(`recipe:${runId}:`.length) || null,
            prompt: text(pendingGateRows[0]?.plan)
          }
        : null
  }
}

/**
 * Đọc view card cho 1 run (hoặc run mới nhất của room khi `runId` vắng).
 * Trả null khi DB/bảng chưa có hoặc run không tồn tại.
 */
export function readRecipeRunCardView(
  dbPath: string,
  args: { runId?: string; room?: string } = {}
): RecipeRunCardView | null {
  let db: DatabaseSync
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
  } catch {
    return null
  }
  db.exec('PRAGMA busy_timeout = 5000;')
  try {
    const rows = args.runId
      ? queryRows(
          db,
          'SELECT run_id, recipe_id, manifest_json, inputs_json, room, status, reason, created_at, finished_at FROM recipe_runs WHERE run_id = ?',
          args.runId
        )
      : args.room
        ? queryRows(
            db,
            'SELECT run_id, recipe_id, manifest_json, inputs_json, room, status, reason, created_at, finished_at FROM recipe_runs WHERE room = ? ORDER BY created_at DESC LIMIT 1',
            args.room
          )
        : queryRows(
            db,
            'SELECT run_id, recipe_id, manifest_json, inputs_json, room, status, reason, created_at, finished_at FROM recipe_runs ORDER BY created_at DESC LIMIT ?',
            MAX_RUNS
          )
    return rows[0] ? cardViewOfRun(db, rows[0]) : null
  } catch {
    // DB chưa có bảng recipe (bản cũ) — chưa có gì để trình bày.
    return null
  } finally {
    db.close()
  }
}

/** Bản tối giản của mọi run gần đây — đủ neo card (scheduler) và phát hiện run mới. */
export function readRecipeRunCardSummaries(dbPath: string): {
  runId: string
  room: string
  status: RecipeLifecycleStatus
  recipeId: string
  recipeName: string
  task: string | null
  startedAt: number
}[] {
  let db: DatabaseSync
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
  } catch {
    return []
  }
  db.exec('PRAGMA busy_timeout = 5000;')
  try {
    return queryRows(
      db,
      'SELECT run_id, recipe_id, manifest_json, inputs_json, room, status, created_at FROM recipe_runs ORDER BY created_at DESC LIMIT ?',
      MAX_RUNS
    ).flatMap((row) => {
      const runId = text(row.run_id)
      const room = text(row.room)
      if (!runId || !room) {
        return []
      }
      const manifest = parseManifest(text(row.manifest_json))
      return [
        {
          runId,
          room,
          status: lifecycleOf(row.status),
          recipeId: text(row.recipe_id) ?? '',
          recipeName: text(manifest.name) ?? text(row.recipe_id) ?? '',
          task: taskOfInputs(text(row.inputs_json)),
          startedAt: integer(row.created_at) ?? 0
        }
      ]
    })
  } catch {
    return []
  } finally {
    db.close()
  }
}
