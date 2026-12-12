// Recipe IPC handlers (2.3.36 port) — surface renderer cho RecipePanel:
// recipe:preview (plan-preview read-only), recipe:run (mutation owner action —
// engine-side fence/permission), recipe:status (per-run progress). Runner dùng
// team-chat.db + kit bins như CLI `orca recipe` (src/cli/recipes/recipe-handlers.ts
// là mẫu): cùng catalog, cùng store, cùng seams. Handlers thuần test được không
// cần electron; registerRecipeHandlers gọi 1 lần ở register-core. Phần mapping
// thuần (preview tree, progress rows) ở recipe-handlers-view.ts.
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { BrowserWindow, ipcMain } from 'electron'
import {
  createBundledRecipeCatalog,
  recipeContentHash,
  validateRecipe,
  type RecipeDefinition
} from '../recipes'
import { createRecipeRunBinSeams } from '../recipes-runner/recipe-run-bin-seams'
import { resolveTeamChatDbPath } from '../recipes-runner/recipe-run-db-path'
import { preflightRecipeRun, runRecipe } from '../recipes-runner/recipe-run-engine'
import { validateRunInputs } from '../recipes-runner/recipe-run-inputs'
import { createRecipeRunStore } from '../recipes-runner/recipe-run-store'
import { handleRecipePreview, toRunSteps } from './recipe-handlers-view'

function newRunId(): string {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
  return `run-${stamp}-${randomBytes(2).toString('hex')}`
}

/** Room mặc định cho run từ panel: room có charter (ưu tiên) trong các room có worktree. */
function selectRoom(dbPath: string): string | null {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  db.exec('PRAGMA busy_timeout = 5000;')
  try {
    const rooms = (
      db
        .prepare("SELECT id FROM rooms WHERE worktree IS NOT NULL AND worktree != '' ORDER BY id")
        .all() as { id: string }[]
    ).map((row) => row.id)
    if (rooms.length === 0) {
      return null
    }
    let charterRows: { room: string }[] = []
    try {
      charterRows = db.prepare('SELECT DISTINCT room FROM recipe_charters').all() as {
        room: string
      }[]
    } catch {
      // DB cũ chưa có bảng charter — fallback room đầu.
    }
    const chartered = new Set(charterRows.map((row) => row.room))
    return rooms.find((room) => chartered.has(room)) ?? rooms[0]
  } finally {
    db.close()
  }
}

function readRoomContext(
  dbPath: string,
  room: string
): { charter: Map<string, string[]>; roomWorktree: string } {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  db.exec('PRAGMA busy_timeout = 5000;')
  try {
    const worktree = (
      db.prepare('SELECT worktree FROM rooms WHERE id = ?').all(room) as {
        worktree: string | null
      }[]
    )[0]?.worktree
    if (typeof worktree !== 'string' || worktree.length === 0) {
      throw new Error(`Room "${room}" chưa gắn worktree — recipe R2.0 cần room có worktree`)
    }
    const charter = new Map<string, string[]>()
    try {
      for (const row of db
        .prepare('SELECT role, seats_json FROM recipe_charters WHERE room = ? ORDER BY role')
        .all(room) as { role: string; seats_json: string }[]) {
        charter.set(row.role, JSON.parse(row.seats_json) as string[])
      }
    } catch {
      // Bảng charter chưa tồn tại trong DB cũ → charter rỗng, preflight sẽ fail-loud vai thiếu.
    }
    return { charter, roomWorktree: worktree }
  } finally {
    db.close()
  }
}

function parseRecipeManifest(manifestJson: string): RecipeDefinition {
  let value: unknown
  try {
    value = JSON.parse(manifestJson)
  } catch (error) {
    throw new Error(
      `Run manifest snapshot hỏng: ${error instanceof Error ? error.message : String(error)}`
    )
  }
  const issues = validateRecipe(value)
  if (issues.length > 0) {
    throw new Error(`Run manifest snapshot hỏng: ${issues.map((issue) => issue.code).join(', ')}`)
  }
  return value as RecipeDefinition
}

async function executeRun(
  room: string,
  recipe: RecipeDefinition,
  runId: string,
  inputs: Record<string, unknown>,
  notifyStatusChanged: () => void
): Promise<void> {
  const dbPath = resolveTeamChatDbPath()
  const roomContext = readRoomContext(dbPath, room)
  const store = createRecipeRunStore(dbPath)
  try {
    preflightRecipeRun({ recipe, charter: roomContext.charter })
    const seams = createRecipeRunBinSeams({
      room,
      // Trong app, không truyền from — orchestration tự mang identity (pilot finding #6).
      from: '',
      runId,
      charter: roomContext.charter,
      roomWorktree: roomContext.roomWorktree,
      dbPath,
      store,
      binDir: process.env.ORCA_RECIPE_BIN_DIR
    })
    const outcome = await runRecipe(
      recipe,
      { runId, room, inputs, charter: roomContext.charter },
      seams,
      []
    )
    if (outcome.status === 'done') {
      store.finishRun(runId, 'done')
    } else {
      store.finishRun(runId, 'blocked', outcome.reason)
    }
  } catch (error) {
    store.finishRun(runId, 'failed', error instanceof Error ? error.message : String(error))
  } finally {
    store.close()
    notifyStatusChanged()
  }
}

export function handleRecipeRun(rawArgs?: unknown): {
  ok: boolean
  reason?: string
  runId?: string
} {
  const args = rawArgs as { recipeId?: unknown; confirmed?: unknown; inputs?: unknown } | undefined
  if (!args || typeof args.recipeId !== 'string') {
    return { ok: false, reason: 'recipe:run thiếu recipeId' }
  }
  if (args.confirmed !== true) {
    return { ok: false, reason: 'recipe:run cần confirmed: true (owner action)' }
  }
  const entry = createBundledRecipeCatalog().get(args.recipeId)
  if (entry === undefined) {
    return { ok: false, reason: `Recipe "${args.recipeId}" không có trong catalog` }
  }
  const inputs =
    args.inputs !== undefined && typeof args.inputs === 'object' && args.inputs !== null
      ? (args.inputs as Record<string, unknown>)
      : {}
  const inputIssues = validateRunInputs(entry.recipe, inputs)
  if (inputIssues.length > 0) {
    return {
      ok: false,
      reason: `Inputs không hợp lệ: ${inputIssues
        .map((issue) => `${issue.field} (${issue.message})`)
        .join('; ')}`
    }
  }
  const dbPath = resolveTeamChatDbPath()
  const room = selectRoom(dbPath)
  if (room === null) {
    return {
      ok: false,
      reason: 'Không có room nào gắn worktree — recipe R2.0 cần room có worktree'
    }
  }
  const runId = newRunId()
  createRecipeRunStore(dbPath).createRun({
    runId,
    recipeId: entry.recipe.id,
    contentHash: recipeContentHash(entry.recipe),
    manifestJson: JSON.stringify(entry.recipe),
    inputsJson: JSON.stringify(inputs),
    room
  })
  // Trả runId ngay, chạy nền — renderer nghe ping 'recipe:status' rồi fetch per-run.
  void executeRun(room, entry.recipe, runId, inputs, () => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('recipe:status')
    }
  })
  return { ok: true, runId }
}

export function handleRecipeStatus(rawArgs?: unknown): {
  ok: boolean
  reason?: string
  run?: {
    runId: string
    recipeId: string
    status: string
    steps: { stepId: string; iteration: number; status: string }[]
  }
} {
  const args = rawArgs as { runId?: unknown } | undefined
  if (!args || typeof args.runId !== 'string') {
    return { ok: false, reason: 'recipe:status thiếu runId' }
  }
  const store = createRecipeRunStore(resolveTeamChatDbPath())
  try {
    const run = store.getRun(args.runId)
    if (run === undefined) {
      return { ok: false, reason: `Run "${args.runId}" không tồn tại` }
    }
    const doneSteps = store.listDoneSteps(args.runId)
    const steps = toRunSteps(parseRecipeManifest(run.manifestJson), doneSteps)
    // Trạng thái step chưa settle giữa run: 'running' khi run vẫn chạy, 'failed' khi run failed.
    for (const step of steps) {
      if (step.status === 'pending' && run.status === 'failed') {
        step.status = 'failed'
      }
    }
    return {
      ok: true,
      run: {
        runId: run.runId,
        recipeId: run.recipeId,
        status: run.status === 'running' ? 'running' : run.status,
        steps
      }
    }
  } finally {
    store.close()
  }
}

export function registerRecipeHandlers(): void {
  ipcMain.handle('recipe:preview', (_event, rawArgs?: unknown) => handleRecipePreview(rawArgs))
  ipcMain.handle('recipe:run', (_event, rawArgs?: unknown) => handleRecipeRun(rawArgs))
  ipcMain.handle('recipe:status', (_event, rawArgs?: unknown) => handleRecipeStatus(rawArgs))
}
