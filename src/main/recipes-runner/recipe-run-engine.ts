import type { RecipeDefinition, RecipeNode } from '../recipes'
import {
  RecipeRunValueStore,
  resolveRecipeOutputs,
  stableValueToString,
  type StepNode
} from './recipe-run-value-resolution'

// R2.0 engine (design §5–§7): state machine thuần seam-driven theo mô hình runner
// cũ P1-3 — engine không biết team-orch/sqlite; mọi side effect qua seams. Chạy
// tuần tự flatten `sequence`; `parallel`/`repeat`/`watch` fail-loud. Checkpoint
// sau mỗi step settled; resume bỏ qua step done nhưng giữ output cũ để feed $node.

export type StepRunRecord = {
  runId: string
  stepId: string
  iteration: number
  status: 'done'
  dispatchId: string
  output: string
}

export type HumanGateNode = Extract<RecipeNode, { type: 'human_gate' }>

export type RecipeRunSeams = {
  dispatchStep(args: { node: StepNode; renderedPrompt: string }): Promise<{
    dispatchId: string
    output: string
  }>
  humanGate(args: { node: HumanGateNode; runId: string }): Promise<'approved'>
  roomLine(args: { id: string; text: string; room: string }): void
  escalateBlocked(args: { runId: string; stepId: string; reason: string }): void
  saveStepRun(record: StepRunRecord): void
}

export type RecipeRunOutcome =
  | { status: 'done'; outputs: Record<string, unknown> }
  | { status: 'blocked'; stepId: string; reason: string }

export type ResumedStepRun = { stepId: string; iteration: number; output: string | null }

const RUNTIME_SUPPORTED_TYPES = new Set(['step', 'sequence', 'human_gate'])
const ITERATION = 1

function flattenRunNodes(nodes: readonly RecipeNode[]): RecipeNode[] {
  const flat: RecipeNode[] = []
  for (const node of nodes) {
    if (node.type === 'sequence') {
      flat.push(...flattenRunNodes(node.steps))
      continue
    }
    flat.push(node)
  }
  return flat
}

function assertRuntimeSupported(node: RecipeNode): void {
  if (!RUNTIME_SUPPORTED_TYPES.has(node.type)) {
    throw new Error(
      `UNSUPPORTED_AT_RUNTIME: node "${node.id}" (${node.type}) — R2.0 chưa chạy loại này`
    )
  }
}

/** Quét cây TRƯỚC step đầu (design §6): node chưa hỗ trợ, vai thiếu seat, seat chết,
 *  human_gate không phải owner — đều fail-loud, không thi công một phần. */
export function preflightRecipeRun(args: {
  recipe: RecipeDefinition
  charter: ReadonlyMap<string, readonly string[]>
  liveSeats: ReadonlySet<string>
}): void {
  const flat = flattenRunNodes(args.recipe.steps)
  const unsupported = flat.filter((node) => !RUNTIME_SUPPORTED_TYPES.has(node.type))
  if (unsupported.length > 0) {
    const detail = unsupported.map((node) => `"${node.id}" (${node.type})`).join(', ')
    throw new Error(`UNSUPPORTED_AT_RUNTIME ở R2.0: ${detail}`)
  }
  const missingRoles = [
    ...new Set(
      flat
        .filter((node): node is StepNode => node.type === 'step')
        .map((node) => node.agentRef)
        .filter((role) => (args.charter.get(role) ?? []).length === 0)
    )
  ]
  if (missingRoles.length > 0) {
    throw new Error(`Charter thiếu vai mà recipe cần: ${missingRoles.join(', ')}`)
  }
  for (const node of flat) {
    if (node.type !== 'step') {
      continue
    }
    const dead = (args.charter.get(node.agentRef) ?? []).filter((seat) => !args.liveSeats.has(seat))
    if (dead.length === (args.charter.get(node.agentRef) ?? []).length) {
      throw new Error(`Vai ${node.agentRef} không còn seat sống: ${dead.join(', ')}`)
    }
  }
  for (const node of flat) {
    if (node.type === 'human_gate' && node.authorityRef !== 'owner') {
      throw new Error(
        `human_gate "${node.id}" authorityRef "${node.authorityRef}" — R2.0 chỉ duyệt qua owner, không map bot`
      )
    }
  }
}

function buildStepTaskText(node: StepNode, resolvedInputs: Record<string, unknown>): string {
  const blocks: string[] = []
  if (node.prompt !== undefined && node.prompt.length > 0) {
    blocks.push(node.prompt)
  }
  const entries = Object.entries(resolvedInputs)
  if (entries.length > 0) {
    blocks.push(
      `Inputs:\n${entries.map(([name, value]) => `- ${name}: ${stableValueToString(value)}`).join('\n')}`
    )
  }
  return blocks.join('\n\n')
}

/** DONE text của worker gán cho mọi output port đã khai báo của step — các port là
 *  các khung nhìn cùng báo cáo (R2.0 chưa tách field). */
function seedNodeOutputs(store: RecipeRunValueStore, node: StepNode, output: string): void {
  for (const name of Object.keys(node.outputs ?? {})) {
    store.setNodeOutput(node.id, name, output)
  }
}

export async function runRecipe(
  recipe: RecipeDefinition,
  context: {
    runId: string
    room: string
    inputs: Record<string, unknown>
    charter: ReadonlyMap<string, readonly string[]>
  },
  seams: RecipeRunSeams,
  resumedDoneSteps: readonly ResumedStepRun[] = []
): Promise<RecipeRunOutcome> {
  const flat = flattenRunNodes(recipe.steps)
  const byId = new Map(flat.map((node) => [node.id, node]))
  const store = new RecipeRunValueStore(context.inputs)
  const doneKeys = new Set(resumedDoneSteps.map((step) => `${step.stepId}:${step.iteration}`))
  for (const resumed of resumedDoneSteps) {
    const node = byId.get(resumed.stepId)
    if (node === undefined || node.type !== 'step') {
      throw new Error(`Resume: step "${resumed.stepId}" không còn là step chạy được trong recipe`)
    }
    seedNodeOutputs(store, node, resumed.output ?? '')
  }

  for (const node of flat) {
    assertRuntimeSupported(node)
    if (node.type === 'human_gate') {
      try {
        await seams.humanGate({ node, runId: context.runId })
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        seams.roomLine({
          id: `recipe:${context.runId}:${node.id}:${ITERATION}:blocked`,
          text: `⛔ human_gate ${node.id} bị từ chối: ${reason}`,
          room: context.room
        })
        seams.escalateBlocked({ runId: context.runId, stepId: node.id, reason })
        return { status: 'blocked', stepId: node.id, reason }
      }
      continue
    }
    if (node.type !== 'step' || doneKeys.has(`${node.id}:${ITERATION}`)) {
      continue
    }
    seams.roomLine({
      id: `recipe:${context.runId}:${node.id}:${ITERATION}:started`,
      text: `▶ ${node.agentRef} nhận step ${node.id} (run ${context.runId})`,
      room: context.room
    })
    const renderedPrompt = buildStepTaskText(node, store.resolveStepInputs(node))
    let settled: Awaited<ReturnType<RecipeRunSeams['dispatchStep']>>
    try {
      settled = await seams.dispatchStep({ node, renderedPrompt })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      seams.roomLine({
        id: `recipe:${context.runId}:${node.id}:${ITERATION}:blocked`,
        text: `⛔ step ${node.id} dispatch thất bại: ${reason}`,
        room: context.room
      })
      seams.escalateBlocked({ runId: context.runId, stepId: node.id, reason })
      return { status: 'blocked', stepId: node.id, reason }
    }
    seedNodeOutputs(store, node, settled.output)
    seams.saveStepRun({
      runId: context.runId,
      stepId: node.id,
      iteration: ITERATION,
      status: 'done',
      dispatchId: settled.dispatchId,
      output: settled.output
    })
    seams.roomLine({
      id: `recipe:${context.runId}:${node.id}:${ITERATION}:settled`,
      text: `✔ ${node.id} settled (dispatch ${settled.dispatchId})`,
      room: context.room
    })
  }
  return { status: 'done', outputs: resolveRecipeOutputs(recipe, store) }
}
