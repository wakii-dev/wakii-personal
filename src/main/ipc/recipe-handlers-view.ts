// Recipe view mapping (2.3.36 port) — thuần, không electron: cây RecipeNode →
// RecipePreviewStep cho plan-preview, requiredInputs lookup, manifest → hàng
// progress per-step cho recipe:status. Tách khỏi recipe-handlers.ts (oxlint
// max-lines); recipe-handlers.ts giữ IPC + engine wiring.
import { createBundledRecipeCatalog, type RecipeDefinition, type RecipeNode } from '../recipes'
import type { RecipePreviewStep } from '../../shared/recipes/recipe-wire'

function toPreviewStep(node: RecipeNode): RecipePreviewStep {
  if (node.type === 'repeat') {
    return {
      stepId: node.id,
      type: 'repeat',
      agent: 'loop',
      maxIterations: node.maxIterations,
      onMaxIterations: node.onMaxIterations,
      exitCondition:
        typeof node.stopCondition?.containsText === 'string'
          ? { containsText: node.stopCondition.containsText }
          : null,
      steps: node.steps.map(toPreviewStep)
    }
  }
  if (node.type === 'sequence' || node.type === 'parallel') {
    return {
      stepId: node.id,
      type: 'step',
      agent: node.type,
      steps: (node.type === 'sequence' ? node.steps : node.branches).map(toPreviewStep)
    }
  }
  if (node.type === 'human_gate') {
    return { stepId: node.id, type: 'step', agent: 'owner', description: node.prompt }
  }
  if (node.type === 'step') {
    return {
      stepId: node.id,
      type: 'step',
      agent: node.agentRef,
      description: node.prompt,
      outputs: node.outputs === undefined ? undefined : Object.keys(node.outputs)
    }
  }
  // watch → lá mờ (group steps không rõ ràng ở contract watch) — chỉ hiện nhãn.
  return { stepId: node.id, type: 'step', agent: node.type }
}

export function handleRecipePreview(rawArgs?: unknown): {
  ok: boolean
  reason?: string
  preview?: {
    recipeId: string
    name: string
    description?: string
    requiredInputs?: { name: string; description?: string }[]
    steps: RecipePreviewStep[]
  }
} {
  const args = rawArgs as { recipeId?: unknown } | undefined
  if (!args || typeof args.recipeId !== 'string') {
    return { ok: false, reason: 'recipe:preview thiếu recipeId' }
  }
  const entry = createBundledRecipeCatalog().get(args.recipeId)
  if (entry === undefined) {
    return { ok: false, reason: `Recipe "${args.recipeId}" không có trong catalog` }
  }
  const requiredInputs = Object.entries(entry.recipe.inputs ?? {})
    .filter(([, port]) => port.required === true)
    .map(([name, port]) => ({ name, description: port.description }))
  return {
    ok: true,
    preview: {
      recipeId: entry.recipe.id,
      name: entry.recipe.name,
      description: entry.recipe.description,
      requiredInputs,
      steps: entry.recipe.steps.map(toPreviewStep)
    }
  }
}

/** Flatten manifest thành hàng progress per-step: 1 hàng per stepId, iteration cao nhất đã settle; chưa settle = pending. */
export function toRunSteps(
  recipe: RecipeDefinition,
  doneSteps: { stepId: string; iteration: number }[]
): { stepId: string; iteration: number; status: string }[] {
  const byStep = new Map<string, { iteration: number }>()
  for (const step of doneSteps) {
    const current = byStep.get(step.stepId)
    if (current === undefined || step.iteration > current.iteration) {
      byStep.set(step.stepId, { iteration: step.iteration })
    }
  }
  const rows: { stepId: string; iteration: number; status: string }[] = []
  const visit = (node: RecipeNode): void => {
    if (node.type === 'sequence' || node.type === 'parallel' || node.type === 'repeat') {
      for (const child of node.type === 'parallel' ? node.branches : node.steps) {
        visit(child)
      }
      return
    }
    const settled = byStep.get(node.id)
    rows.push({
      stepId: node.id,
      iteration: settled?.iteration ?? 1,
      status: settled === undefined ? 'pending' : 'done'
    })
  }
  for (const node of recipe.steps) {
    visit(node)
  }
  return rows
}
