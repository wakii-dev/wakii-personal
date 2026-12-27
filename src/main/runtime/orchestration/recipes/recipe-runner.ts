// P1-3 (item 16 Phase B): state machine chạy RecipeGraph theo thứ tự — sequence + repeat.
// Mỗi step = 1 dispatch thật qua seam `dispatchStep` (worker-start/mailbox hiện có — KHÔNG
// kênh gửi riêng). Interpolation {{x.output}}/{{inputs.y}} là string-append có delimiter rõ,
// output KHÔNG thực thi (security B-5). Checkpoint qua seam `saveStepRun` — crash resume.
// Repeat đúng maxIterations; cạn vòng → escalate-blocked qua seam `escalateBlocked`.
// Room lifecycle line qua seam `roomLine` — idempotent id `recipe:<runId>:<stepId>:<iter>:<stage>`.
import type { RecipeGraph, RecipeNode, RecipeRepeatNode, RecipeStepNode } from './recipe-parser'

export type RecipeRunContext = {
  runId: string
  inputs: Record<string, string>
}

export type StepRunRecord = {
  runId: string
  stepId: string
  iteration: number
  status: 'done'
  dispatchId: string
  output: string
}

export type RunnerSeams = {
  dispatchStep(args: {
    node: RecipeStepNode
    renderedInput: string
    iteration: number
  }): Promise<{ dispatchId: string; output: string }>
  saveStepRun(record: StepRunRecord): void
  escalateBlocked(args: {
    runId: string
    stepId: string
    iteration: number
    lastOutput: string
  }): void
  roomLine(args: {
    runId: string
    stepId: string
    iteration: number
    stage: 'started' | 'settled' | 'blocked'
    text: string
  }): void
}

const INTERPOLATION_PATTERN = /\{\{([\w.]+)\}\}/g

/** String-append thay {{path}} bằng giá trị đã lưu — delimiter là chính text spec, output
 *  KHÔNG thực thi. Biết không thì giữ nguyên token (rõ ràng hơn im lặng xoá). */
export function interpolate(template: string, values: Record<string, string>): string {
  return template.replace(INTERPOLATION_PATTERN, (token, path: string) => values[path] ?? token)
}

export function roomLineId(
  runId: string,
  stepId: string,
  iteration: number,
  stage: string
): string {
  return `recipe:${runId}:${stepId}:${iteration}:${stage}`
}

function collectOutputs(node: RecipeNode, iteration: number, stored: Record<string, string>): void {
  if (node.type === 'repeat') {
    for (const step of node.steps) {
      stored[`${step.id}.output`] = stored[`__iter:${iteration}:${step.id}`] ?? ''
    }
    return
  }
  stored[`${node.id}.output`] = stored[`__iter:${iteration}:${node.id}`] ?? ''
  stored[`${node.id}.agent`] = node.agent
}

export async function runRecipe(
  graph: RecipeGraph,
  context: RecipeRunContext,
  seams: RunnerSeams
): Promise<{ status: 'done' | 'blocked'; blockedAt?: string }> {
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(context.inputs)) {
    values[`inputs.${key}`] = value
  }
  for (const node of graph.nodes) {
    const outcome = await runNode(node, context, values, seams, 1)
    collectOutputs(node, 1, values)
    if (outcome === 'blocked') {
      return { status: 'blocked', blockedAt: node.id }
    }
  }
  return { status: 'done' }
}

async function runNode(
  node: RecipeNode,
  context: RecipeRunContext,
  values: Record<string, string>,
  seams: RunnerSeams,
  iteration: number
): Promise<'done' | 'blocked'> {
  if (node.type === 'repeat') {
    return runRepeat(node, context, values, seams)
  }
  return runStep(node, context, values, seams, iteration)
}

async function runRepeat(
  node: RecipeRepeatNode,
  context: RecipeRunContext,
  values: Record<string, string>,
  seams: RunnerSeams
): Promise<'done' | 'blocked'> {
  for (let iteration = 1; iteration <= node.maxIterations; iteration += 1) {
    let lastOutput = ''
    let approved = false
    for (const step of node.steps) {
      const status = await runStep(step, context, values, seams, iteration)
      if (status === 'blocked') {
        return 'blocked'
      }
      const stepOutput = values[`__iter:${iteration}:${step.id}`] ?? ''
      lastOutput = stepOutput
      const exitText = node.exitCondition?.containsText
      if (step.agent === 'warden' && stepOutput.includes('APPROVED')) {
        approved = true
      }
      if (exitText && stepOutput.includes(exitText)) {
        return 'done'
      }
    }
    void lastOutput
    if (approved) {
      return 'done'
    }
  }
  // Cạn vòng maxIterations mà chưa thoát → escalate-blocked (không vòng 4 — AC4).
  seams.escalateBlocked({
    runId: context.runId,
    stepId: node.id,
    iteration: node.maxIterations,
    lastOutput: ''
  })
  seams.roomLine({
    runId: context.runId,
    stepId: node.id,
    iteration: node.maxIterations,
    stage: 'blocked',
    text: `⚙ recipe ${context.runId}: ${node.id} cạn ${node.maxIterations} vòng — escalate-blocked`
  })
  return 'blocked'
}

async function runStep(
  step: RecipeStepNode,
  context: RecipeRunContext,
  values: Record<string, string>,
  seams: RunnerSeams,
  iteration: number
): Promise<'done' | 'blocked'> {
  const renderedInput = step.input ? interpolate(step.input, values) : ''
  seams.roomLine({
    runId: context.runId,
    stepId: step.id,
    iteration,
    stage: 'started',
    text: `⚙ ${step.agent} took step ${step.id}`
  })
  const { dispatchId, output } = await seams.dispatchStep({
    node: step,
    renderedInput,
    iteration
  })
  values[`__iter:${iteration}:${step.id}`] = output
  values[`${step.id}.output`] = output
  seams.saveStepRun({
    runId: context.runId,
    stepId: step.id,
    iteration,
    status: 'done',
    dispatchId,
    output
  })
  seams.roomLine({
    runId: context.runId,
    stepId: step.id,
    iteration,
    stage: 'settled',
    text: `⚙ ${step.id} finished`
  })
  return 'done'
}
