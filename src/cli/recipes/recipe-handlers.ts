import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  createBundledRecipeCatalog,
  loadProjectRecipes,
  recipeContentHash,
  validateRecipe,
  type ProjectRecipeEntry,
  type RecipeDefinition
} from '../../main/recipes'
import { createRecipeRunBinSeams } from '../../main/recipes-runner/recipe-run-bin-seams'
import { resolveTeamChatDbPath } from '../../main/recipes-runner/recipe-run-db-path'
import { preflightRecipeRun, runRecipe } from '../../main/recipes-runner/recipe-run-engine'
import { validateRunInputs } from '../../main/recipes-runner/recipe-run-inputs'
import { createRecipeRunStore } from '../../main/recipes-runner/recipe-run-store'
import type { CommandHandler } from '../dispatch/dispatch'

// `orca recipe …` (R2.0 design §9): local-only — không cần RuntimeClient; runner
// nói chuyện với team-chat.db + kit bins. Inputs phải qua [PLAN] gate của PM trước
// khi gọi lệnh này (validation không phải authorization).

function requireFlag(flags: Map<string, string | boolean>, name: string): string {
  const value = flags.get(name)
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Missing --${name}`)
  }
  return value
}

function parseInputsJson(raw: string): Record<string, unknown> {
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: JSON.parse trả unknown; validateRunInputs duyệt từng entry phía dưới nên shape sai sẽ bị bắt.
    return JSON.parse(raw) as Record<string, unknown>
  } catch (error) {
    throw new Error(
      `--inputs không phải JSON: ${error instanceof Error ? error.message : String(error)}`
    )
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
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: validateRecipe vừa duyệt qua giá trị này theo hợp đồng Recipe v1.
  return value as RecipeDefinition
}

/** Seat sống = worker đăng ký trong room, chưa kết thúc (ended_at IS NULL). */
function readRoomContext(
  dbPath: string,
  room: string
): {
  charter: Map<string, string[]>
  liveSeats: Set<string>
  roomWorktree: string
} {
  const db = new DatabaseSync(dbPath, { readOnly: true })
  db.exec('PRAGMA busy_timeout = 5000;')
  try {
    const liveSeats = new Set(
      (
        db
          .prepare('SELECT DISTINCT name FROM workers WHERE room = ? AND ended_at IS NULL')
          .all(room) as { name: string }[]
      ).map((row) => row.name)
    )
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
    return { charter, liveSeats, roomWorktree: worktree }
  } finally {
    db.close()
  }
}

/** Bundled trước, project của worktree room (hoặc cwd khi list) sau. */
function resolveRecipe(recipeId: string, root: string): ProjectRecipeEntry | undefined {
  const bundled = createBundledRecipeCatalog().get(recipeId)
  if (bundled !== undefined) {
    return { recipe: bundled.recipe, contentHash: bundled.contentHash, source: 'bundled' }
  }
  return loadProjectRecipes(root).recipes.find((entry) => entry.recipe.id === recipeId)
}

function newRunId(): string {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
  return `run-${stamp}-${randomBytes(2).toString('hex')}`
}

async function executeRun(
  room: string,
  from: string,
  recipe: RecipeDefinition,
  runId: string,
  inputs: Record<string, unknown>,
  resumedDoneSteps: Parameters<typeof runRecipe>[3]
): Promise<void> {
  const dbPath = resolveTeamChatDbPath()
  const roomContext = readRoomContext(dbPath, room)
  const store = createRecipeRunStore(dbPath)
  preflightRecipeRun({
    recipe,
    charter: roomContext.charter,
    liveSeats: roomContext.liveSeats
  })
  const seams = createRecipeRunBinSeams({
    room,
    from,
    runId,
    charter: roomContext.charter,
    liveSeats: roomContext.liveSeats,
    roomWorktree: roomContext.roomWorktree,
    dbPath,
    store,
    binDir: process.env.ORCA_RECIPE_BIN_DIR
  })
  const outcome = await runRecipe(
    recipe,
    { runId, room, inputs, charter: roomContext.charter },
    seams,
    resumedDoneSteps
  )
  if (outcome.status === 'done') {
    store.finishRun(runId, 'done')
    process.stdout.write(
      `✔ recipe run ${runId} done — outputs:\n${JSON.stringify(outcome.outputs, null, 2)}\n`
    )
    return
  }
  store.finishRun(runId, 'blocked', outcome.reason)
  process.stdout.write(`⛔ recipe run ${runId} blocked ở ${outcome.stepId}: ${outcome.reason}\n`)
  process.exitCode = 1
}

export const RECIPE_HANDLERS: Record<string, CommandHandler> = {
  'recipe list': async (ctx) => {
    const entries = createBundledRecipeCatalog().list()
    const project = loadProjectRecipes(process.cwd())
    if (ctx.json) {
      process.stdout.write(
        `${JSON.stringify(
          [
            ...entries.map((entry) => ({
              id: entry.recipe.id,
              name: entry.recipe.name,
              description: entry.recipe.description,
              contentHash: entry.contentHash,
              scope: 'bundled'
            })),
            ...project.recipes.map((entry) => ({
              id: entry.recipe.id,
              name: entry.recipe.name,
              description: entry.recipe.description,
              contentHash: entry.contentHash,
              scope: 'project',
              source: entry.source
            }))
          ],
          null,
          2
        )}\n`
      )
      return
    }
    for (const entry of entries) {
      process.stdout.write(
        `${entry.recipe.id} — ${entry.recipe.name}: ${entry.recipe.description}\n`
      )
    }
    for (const entry of project.recipes) {
      process.stdout.write(
        `${entry.recipe.id} — ${entry.recipe.name}: ${entry.recipe.description} [project: ${entry.source}]\n`
      )
    }
    for (const issue of project.issues) {
      process.stdout.write(`⚠ ${issue.file}: ${issue.problems.split('\n')[0]}\n`)
    }
  },

  'recipe run': async (ctx) => {
    const recipeId = requireFlag(ctx.flags, 'recipe')
    const room = requireFlag(ctx.flags, 'channel')
    const from = requireFlag(ctx.flags, 'from')
    const explicitRunId = ctx.flags.get('run-id')
    const runId =
      typeof explicitRunId === 'string' && explicitRunId.length > 0 ? explicitRunId : newRunId()
    const roomContextForRecipe = readRoomContext(resolveTeamChatDbPath(), room)
    const entry = resolveRecipe(recipeId, roomContextForRecipe.roomWorktree)
    if (entry === undefined) {
      throw new Error(
        `Recipe "${recipeId}" không có trong catalog (bundled + .wakii/recipes của room) — chạy \`orca recipe list\``
      )
    }
    const inputs = parseInputsJson(requireFlag(ctx.flags, 'inputs'))
    const inputIssues = validateRunInputs(entry.recipe, inputs)
    if (inputIssues.length > 0) {
      throw new Error(
        `Inputs không hợp lệ:\n${inputIssues
          .map((issue) => `- ${issue.field}: ${issue.message}`)
          .join('\n')}`
      )
    }
    createRecipeRunStore(resolveTeamChatDbPath()).createRun({
      runId,
      recipeId,
      contentHash: entry.contentHash,
      manifestJson: JSON.stringify(entry.recipe),
      inputsJson: JSON.stringify(inputs),
      room
    })
    await executeRun(room, from, entry.recipe, runId, inputs, [])
  },

  'recipe resume': async (ctx) => {
    const runId = requireFlag(ctx.flags, 'run-id')
    const store = createRecipeRunStore(resolveTeamChatDbPath())
    const run = store.getRun(runId)
    if (run === undefined) {
      throw new Error(`Run "${runId}" không tồn tại`)
    }
    if (run.status !== 'running' && run.status !== 'blocked') {
      throw new Error(`Run "${runId}" đã kết thúc (${run.status}) — không resume`)
    }
    const recipe = parseRecipeManifest(run.manifestJson)
    if (recipeContentHash(recipe) !== run.contentHash && !ctx.flags.has('force-hash')) {
      throw new Error(
        `Snapshot recipe lúc start (hash ${run.contentHash}) lệch hash hiện tính — dùng --force-hash để vẫn resume`
      )
    }
    const inputs = parseInputsJson(run.inputsJson)
    const doneSteps = store.listDoneSteps(runId).map((step) => ({
      stepId: step.stepId,
      iteration: step.iteration,
      output: step.output
    }))
    await executeRun(run.room, 'captain', recipe, runId, inputs, doneSteps)
  },

  'recipe status': async (ctx) => {
    const runId = requireFlag(ctx.flags, 'run-id')
    const store = createRecipeRunStore(resolveTeamChatDbPath())
    const run = store.getRun(runId)
    if (run === undefined) {
      throw new Error(`Run "${runId}" không tồn tại`)
    }
    const steps = store.listDoneSteps(runId)
    if (ctx.json) {
      process.stdout.write(`${JSON.stringify({ run, doneSteps: steps }, null, 2)}\n`)
      return
    }
    process.stdout.write(
      `run ${run.runId} recipe ${run.recipeId} @ ${run.room} — ${run.status}${run.reason ? ` (${run.reason})` : ''}\n`
    )
    for (const step of steps) {
      process.stdout.write(
        `  ✔ ${step.stepId} [iter ${step.iteration}] dispatch ${step.dispatchId ?? '-'}\n`
      )
    }
  },

  'recipe charter set': async (ctx) => {
    const room = requireFlag(ctx.flags, 'channel')
    const role = requireFlag(ctx.flags, 'role')
    const seats = requireFlag(ctx.flags, 'seats')
      .split(',')
      .map((seat) => seat.trim())
      .filter((seat) => seat.length > 0)
    if (seats.length === 0) {
      throw new Error('--seats cần ít nhất một tên worker')
    }
    createRecipeRunStore(resolveTeamChatDbPath()).setCharter({ room, role, seats })
    process.stdout.write(`✔ charter ${room}: ${role} → ${seats.join(', ')}\n`)
  },

  'recipe charter show': async (ctx) => {
    const room = requireFlag(ctx.flags, 'channel')
    const rows = createRecipeRunStore(resolveTeamChatDbPath()).listCharterSeats(room)
    if (ctx.json) {
      process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`)
      return
    }
    if (rows.length === 0) {
      process.stdout.write(`Room "${room}" chưa có charter.\n`)
      return
    }
    for (const row of rows) {
      process.stdout.write(`${row.role} → ${row.seats.join(', ')}\n`)
    }
  }
}
