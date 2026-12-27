// P1-1 (item 16 Phase B): recipe YAML → DAG nghiêm ngặt. Recipe nằm trong repo nhưng
// nhiều agent viết → coi như input KHÔNG TIN CẬY: deny unknown field, cap cứng
// (maxIterations ≤5, tổng step ≤40, depth ≤4), agent phải thuộc whitelist vai khai báo.
// Lỗi parse/validate ném RecipeParseError với tên lỗi rõ — không run khi fail.
import { parse as parseYaml } from 'yaml'

export const RECIPE_MAX_ITERATIONS = 5
export const RECIPE_MAX_TOTAL_STEPS = 40
export const RECIPE_MAX_DEPTH = 4
/** Vai team ops được recipe nhắc tới trong agent/fallback — ngoài danh sách này là reject. */
export const RECIPE_AGENT_ROLES = [
  'smith',
  'weaver',
  'forge',
  'mason',
  'warden',
  'scout',
  'bug-hunter',
  'impact-analyst',
  'reviewer',
  'captain'
] as const

export type RecipeStepNode = {
  id: string
  type: 'step'
  agent: string
  description: string
  input?: string
  outputs: string[]
}

export type RecipeRepeatNode = {
  id: string
  type: 'repeat'
  maxIterations: number
  onMaxIterations: 'escalate-blocked'
  steps: RecipeStepNode[]
  exitCondition?: { containsText: string }
}

export type RecipeNode = RecipeStepNode | RecipeRepeatNode

export type RecipeGraph = {
  name: string
  description: string
  inputs: string[]
  nodes: RecipeNode[]
  exitCondition?: { containsText: string }
  totalSteps: number
}

export class RecipeParseError extends Error {
  readonly reason: string
  constructor(reason: string, detail: string) {
    super(`recipe invalid — ${reason}: ${detail}`)
    this.reason = reason
  }
}

const KNOWN_TOP_FIELDS = ['name', 'description', 'inputs', 'steps', 'exitCondition']
const KNOWN_STEP_FIELDS = ['id', 'type', 'agent', 'description', 'input', 'outputs']
const KNOWN_REPEAT_FIELDS = [
  'id',
  'type',
  'maxIterations',
  'onMaxIterations',
  'steps',
  'exitCondition'
]

function fail(reason: string, detail: string): never {
  throw new RecipeParseError(reason, detail)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function denyUnknown(
  fields: readonly string[],
  seen: Record<string, unknown>,
  where: string
): void {
  for (const key of Object.keys(seen)) {
    if (!fields.includes(key)) {
      fail('unknown-field', `${where} có field lạ "${key}" — schema chỉ nhận: ${fields.join(', ')}`)
    }
  }
}

function requireString(seen: Record<string, unknown>, key: string, where: string): string {
  const value = seen[key]
  if (typeof value !== 'string' || !value.trim()) {
    fail('missing-or-invalid', `${where}.${key} phải là chuỗi không rỗng`)
  }
  return value.trim()
}

function parseExitCondition(
  seen: Record<string, unknown>,
  where: string
): { containsText: string } | undefined {
  const raw = seen.exitCondition
  if (raw === undefined) {
    return undefined
  }
  if (!isPlainObject(raw)) {
    fail('invalid-exit-condition', `${where}.exitCondition phải là object { containsText }`)
  }
  const keys = Object.keys(raw)
  if (keys.some((key) => key !== 'containsText')) {
    fail('unknown-field', `${where}.exitCondition chỉ nhận containsText`)
  }
  const containsText = raw.containsText
  if (typeof containsText !== 'string' || !containsText.trim()) {
    fail('invalid-exit-condition', `${where}.exitCondition.containsText phải là chuỗi không rỗng`)
  }
  return { containsText: containsText.trim() }
}

function parseStep(raw: Record<string, unknown>, where: string, depth: number): RecipeStepNode {
  denyUnknown(KNOWN_STEP_FIELDS, raw, where)
  const id = requireString(raw, 'id', where)
  if (raw.type !== 'step') {
    fail('invalid-type', `${where}.type phải là "step"`)
  }
  const agent = requireString(raw, 'agent', where)
  if (
    !RECIPE_AGENT_ROLES.includes(agent as (typeof RECIPE_AGENT_ROLES)[number]) &&
    !/^\{\{[\w.]+\}\}$/.test(agent)
  ) {
    fail(
      'agent-not-whitelisted',
      `${where}.agent "${agent}" không thuộc vai team ops (hoặc template {{<step>.agent}})`
    )
  }
  const description = requireString(raw, 'description', where)
  if (depth > RECIPE_MAX_DEPTH) {
    fail('depth-exceeded', `${where} sâu hơn cap ${RECIPE_MAX_DEPTH}`)
  }
  const outputs = Array.isArray(raw.outputs)
    ? raw.outputs.filter((o): o is string => typeof o === 'string')
    : []
  const input = typeof raw.input === 'string' ? raw.input : undefined
  return { id, type: 'step', agent, description, input, outputs }
}

function parseNode(
  raw: Record<string, unknown>,
  where: string,
  depth: number,
  counter: { total: number }
): RecipeNode {
  denyUnknown(raw.type === 'repeat' ? KNOWN_REPEAT_FIELDS : KNOWN_STEP_FIELDS, raw, where)
  const id = requireString(raw, 'id', where)
  if (raw.type === 'repeat') {
    const maxIterations = raw.maxIterations
    if (
      typeof maxIterations !== 'number' ||
      maxIterations < 1 ||
      maxIterations > RECIPE_MAX_ITERATIONS
    ) {
      fail(
        'max-iterations-exceeded',
        `${where}.maxIterations phải số 1..${RECIPE_MAX_ITERATIONS} (nhận ${String(maxIterations)})`
      )
    }
    if (raw.onMaxIterations !== 'escalate-blocked') {
      fail('invalid-on-max-iterations', `${where}.onMaxIterations phải "escalate-blocked"`)
    }
    if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
      fail('missing-steps', `${where}.steps phải mảng ít nhất 1 step`)
    }
    const exitCondition = parseExitCondition(raw, where)
    const steps = raw.steps.map((entry, index) => {
      if (!isPlainObject(entry)) {
        fail('invalid-step', `${where}.steps[${index}] phải object`)
      }
      counter.total += 1
      return parseStep(entry, `${where}.steps[${index}]`, depth + 1)
    })
    return {
      id,
      type: 'repeat',
      maxIterations,
      onMaxIterations: 'escalate-blocked',
      steps,
      ...(exitCondition ? { exitCondition } : {})
    }
  }
  counter.total += 1
  return parseStep(raw, where, depth)
}

/** YAML text → RecipeGraph. Ném RecipeParseError với tên lỗi rõ khi vi phạm schema/cap. */
export function parseRecipeYaml(text: string): RecipeGraph {
  let raw: unknown
  try {
    raw = parseYaml(text)
  } catch (error) {
    fail('yaml-syntax', error instanceof Error ? error.message : String(error))
  }
  if (!isPlainObject(raw)) {
    fail('invalid-root', 'recipe phải là mapping ở cấp gốc')
  }
  denyUnknown(KNOWN_TOP_FIELDS, raw, 'recipe')
  const name = requireString(raw, 'name', 'recipe')
  const description = requireString(raw, 'description', 'recipe')
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    fail('missing-steps', 'recipe.steps phải mảng ít nhất 1 step')
  }
  const exitCondition = parseExitCondition(raw, 'recipe')
  const counter = { total: 0 }
  const nodes: RecipeNode[] = []
  const seenIds = new Set<string>()
  raw.steps.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      fail('invalid-step', `recipe.steps[${index}] phải object`)
    }
    const node = parseNode(entry, `recipe.steps[${index}]`, 1, counter)
    if (seenIds.has(node.id)) {
      fail('duplicate-id', `step id "${node.id}" trùng`)
    }
    seenIds.add(node.id)
    if (node.type === 'repeat') {
      for (const step of node.steps) {
        if (seenIds.has(step.id)) {
          fail('duplicate-id', `step id "${step.id}" trùng`)
        }
        seenIds.add(step.id)
      }
    }
    nodes.push(node)
  })
  if (counter.total > RECIPE_MAX_TOTAL_STEPS) {
    fail('too-many-steps', `tổng step ${counter.total} vượt cap ${RECIPE_MAX_TOTAL_STEPS}`)
  }
  const inputs = isPlainObject(raw.inputs) ? Object.keys(raw.inputs) : []
  return {
    name,
    description,
    inputs,
    nodes,
    ...(exitCondition ? { exitCondition: exitCondition } : {}),
    totalSteps: counter.total
  }
}
