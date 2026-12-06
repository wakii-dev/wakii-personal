import { createHash } from 'node:crypto'
import { parseDocument } from 'yaml'

export const RECIPE_SCHEMA_VERSION = 1 as const
export const RECIPE_LIMITS = Object.freeze({ maxNodes: 50, maxDepth: 8 })

export type RecipeValueType = 'string' | 'number' | 'boolean' | 'json' | 'artifact_ref'

export type RecipeInput = {
  type: RecipeValueType
  required?: boolean
  description?: string
}

export type RecipeOutput = {
  type: RecipeValueType
  required?: boolean
  description?: string
}

export type RecipeNode =
  | { type: 'step'; id: string; agentRef: string; prompt?: string; inputs?: Record<string, unknown>; outputs?: Record<string, RecipeOutput> }
  | { type: 'sequence'; id: string; steps: RecipeNode[] }
  | { type: 'parallel'; id: string; joinPolicy: 'all' | 'allSettled' | 'any'; branches: RecipeNode[] }
  | { type: 'repeat'; id: string; maxIterations: number; onMaxIterations: 'pause' | 'abort'; stopCondition: Record<string, unknown>; steps: RecipeNode[] }
  | { type: 'watch'; id: string; sourceRef: string; event: string; outputs?: Record<string, RecipeOutput>; timeoutSeconds?: number }
  | { type: 'human_gate'; id: string; authorityRef: string; prompt: string }

export type RecipeDefinition = {
  schemaVersion: 1
  id: string
  name: string
  description: string
  inputs?: Record<string, RecipeInput>
  outputs?: Record<string, RecipeOutput>
  steps: RecipeNode[]
}

export type RecipeIssue = {
  code: string
  path: string
  message: string
}

const NODE_KEYS: Record<RecipeNode['type'], readonly string[]> = {
  step: ['type', 'id', 'agentRef', 'prompt', 'inputs', 'outputs'],
  sequence: ['type', 'id', 'steps'],
  parallel: ['type', 'id', 'joinPolicy', 'branches'],
  repeat: ['type', 'id', 'maxIterations', 'onMaxIterations', 'stopCondition', 'steps'],
  watch: ['type', 'id', 'sourceRef', 'event', 'outputs', 'timeoutSeconds'],
  human_gate: ['type', 'id', 'authorityRef', 'prompt']
}

const ID_PATTERN = /^[a-z][a-z0-9-]{1,62}$/
const REF_PATTERN = /^\$(input|node)\.([a-z][a-z0-9-]{1,62})(?:\.([a-z][a-zA-Z0-9_-]*))?$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

function addIssue(issues: RecipeIssue[], code: string, path: string, message: string): void {
  issues.push({ code, path, message })
}

export function validateRecipe(value: unknown): RecipeIssue[] {
  const issues: RecipeIssue[] = []
  if (!isRecord(value)) {
    return [{ code: 'RECIPE_NOT_OBJECT', path: '$', message: 'Recipe phải là object.' }]
  }

  const allowedRoot = ['schemaVersion', 'id', 'name', 'description', 'inputs', 'outputs', 'steps']
  for (const key of Object.keys(value)) {
    if (!allowedRoot.includes(key)) addIssue(issues, 'UNKNOWN_FIELD', key, `Field không được hỗ trợ: ${key}`)
  }
  if (value.schemaVersion !== RECIPE_SCHEMA_VERSION) {
    addIssue(issues, 'UNSUPPORTED_SCHEMA_VERSION', 'schemaVersion', 'Chỉ hỗ trợ schemaVersion: 1.')
  }
  if (typeof value.id !== 'string' || !ID_PATTERN.test(value.id)) {
    addIssue(issues, 'INVALID_RECIPE_ID', 'id', 'id phải là slug chữ thường, bắt đầu bằng chữ cái.')
  }
  if (typeof value.name !== 'string' || !value.name.trim()) addIssue(issues, 'MISSING_NAME', 'name', 'name là bắt buộc.')
  if (typeof value.description !== 'string' || !value.description.trim()) addIssue(issues, 'MISSING_DESCRIPTION', 'description', 'description là bắt buộc.')
  if (!Array.isArray(value.steps) || value.steps.length === 0) {
    addIssue(issues, 'EMPTY_STEPS', 'steps', 'Recipe phải có ít nhất một node.')
    return issues
  }

  const inputs = isRecord(value.inputs) ? value.inputs : {}
  const nodeIds = new Set<string>()
  const orderedNodeIds: string[] = []
  let nodeCount = 0

  const visit = (node: unknown, path: string, depth: number): void => {
    nodeCount += 1
    if (nodeCount > RECIPE_LIMITS.maxNodes) {
      addIssue(issues, 'NODE_LIMIT_EXCEEDED', path, `Recipe vượt quá ${RECIPE_LIMITS.maxNodes} nodes.`)
      return
    }
    if (depth > RECIPE_LIMITS.maxDepth) {
      addIssue(issues, 'DEPTH_LIMIT_EXCEEDED', path, `Recipe vượt quá depth ${RECIPE_LIMITS.maxDepth}.`)
      return
    }
    if (!isRecord(node) || typeof node.type !== 'string' || !Object.hasOwn(NODE_KEYS, node.type)) {
      addIssue(issues, 'UNKNOWN_NODE_TYPE', path, 'Node type không hợp lệ hoặc chưa được đăng ký.')
      return
    }

    const type = node.type as RecipeNode['type']
    for (const key of Object.keys(node)) {
      if (!NODE_KEYS[type].includes(key)) addIssue(issues, 'UNKNOWN_NODE_FIELD', `${path}.${key}`, `Field không hợp lệ cho node ${type}.`)
    }
    if (typeof node.id !== 'string' || !ID_PATTERN.test(node.id)) {
      addIssue(issues, 'INVALID_NODE_ID', `${path}.id`, 'Node id phải là slug chữ thường.')
    } else if (nodeIds.has(node.id)) {
      addIssue(issues, 'DUPLICATE_NODE_ID', `${path}.id`, `Node id bị trùng: ${node.id}`)
    } else {
      nodeIds.add(node.id)
      orderedNodeIds.push(node.id)
    }

    if (type === 'step' && (typeof node.agentRef !== 'string' || !node.agentRef.trim())) {
      addIssue(issues, 'MISSING_AGENT_REF', `${path}.agentRef`, 'step cần agentRef.')
    }
    if (type === 'watch' && (typeof node.sourceRef !== 'string' || !node.sourceRef.trim() || typeof node.event !== 'string' || !node.event.trim())) {
      addIssue(issues, 'INVALID_WATCH', path, 'watch cần sourceRef và event.')
    }
    if (type === 'human_gate' && (typeof node.authorityRef !== 'string' || !node.authorityRef.trim() || typeof node.prompt !== 'string' || !node.prompt.trim())) {
      addIssue(issues, 'INVALID_HUMAN_GATE', path, 'human_gate cần authorityRef và prompt.')
    }
    if (type === 'parallel' && !['all', 'allSettled', 'any'].includes(String(node.joinPolicy))) {
      addIssue(issues, 'INVALID_JOIN_POLICY', `${path}.joinPolicy`, 'joinPolicy phải là all, allSettled hoặc any.')
    }
    if (type === 'repeat') {
      if (!Number.isInteger(node.maxIterations) || Number(node.maxIterations) < 1 || Number(node.maxIterations) > 10) {
        addIssue(issues, 'INVALID_REPEAT_BUDGET', `${path}.maxIterations`, 'maxIterations phải là số nguyên từ 1 đến 10.')
      }
      if (!['pause', 'abort'].includes(String(node.onMaxIterations))) {
        addIssue(issues, 'INVALID_REPEAT_POLICY', `${path}.onMaxIterations`, 'onMaxIterations phải là pause hoặc abort.')
      }
      if (!isRecord(node.stopCondition) || Object.keys(node.stopCondition).length === 0) {
        addIssue(issues, 'MISSING_STOP_CONDITION', `${path}.stopCondition`, 'repeat cần stopCondition không rỗng.')
      }
    }

    const children = type === 'sequence' || type === 'repeat'
      ? node.steps
      : type === 'parallel' ? node.branches : undefined
    if (children !== undefined) {
      if (!Array.isArray(children) || children.length === 0) {
        addIssue(issues, 'EMPTY_CONTAINER', `${path}.${type === 'parallel' ? 'branches' : 'steps'}`, 'Container phải có ít nhất một child node.')
      } else {
        children.forEach((child, index) => visit(child, `${path}.${type === 'parallel' ? 'branches' : 'steps'}[${index}]`, depth + 1))
      }
    }
  }

  value.steps.forEach((node, index) => visit(node, `steps[${index}]`, 1))

  const checkRefs = (current: unknown, path: string): void => {
    if (typeof current === 'string' && current.startsWith('$')) {
      const match = REF_PATTERN.exec(current)
      if (!match) {
        addIssue(issues, 'INVALID_REFERENCE', path, `Reference không hợp lệ: ${current}`)
      } else if (match[1] === 'input' && !Object.hasOwn(inputs, match[2])) {
        addIssue(issues, 'UNKNOWN_INPUT_REFERENCE', path, `Input không tồn tại: ${match[2]}`)
      } else if (match[1] === 'node' && !nodeIds.has(match[2])) {
        addIssue(issues, 'UNKNOWN_NODE_REFERENCE', path, `Node không tồn tại: ${match[2]}`)
      }
      return
    }
    if (Array.isArray(current)) current.forEach((item, index) => checkRefs(item, `${path}[${index}]`))
    else if (isRecord(current)) for (const [key, item] of Object.entries(current)) checkRefs(item, `${path}.${key}`)
  }
  checkRefs(value.steps, 'steps')

  // Node references must point to an earlier node; this prevents forward/cyclic handoffs.
  const positions = new Map(orderedNodeIds.map((id, index) => [id, index]))
  const checkOrder = (current: unknown, path: string): void => {
    if (typeof current === 'string') {
      const match = REF_PATTERN.exec(current)
      if (match?.[1] === 'node') {
        const from = positions.get(match[2])
        const owner = orderedNodeIds.find((id) => path.includes(id))
        const to = owner ? positions.get(owner) : undefined
        if (from !== undefined && to !== undefined && from >= to) {
          addIssue(issues, 'FORWARD_NODE_REFERENCE', path, 'Node chỉ được tham chiếu output của node đứng trước.')
        }
      }
    } else if (Array.isArray(current)) current.forEach((item, index) => checkOrder(item, `${path}[${index}]`))
    else if (isRecord(current)) for (const [key, item] of Object.entries(current)) checkOrder(item, `${path}.${key}`)
  }
  checkOrder(value.steps, 'steps')
  return issues
}

export function parseRecipeYaml(source: string): RecipeDefinition {
  const document = parseDocument(source, { uniqueKeys: true })
  if (document.errors.length > 0) {
    throw new Error(document.errors.map((error) => error.message).join('; '))
  }
  const value: unknown = document.toJS()
  const issues = validateRecipe(value)
  if (issues.length > 0) {
    throw new Error(issues.map((issue) => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n'))
  }
  return value as RecipeDefinition
}

export function recipeContentHash(recipe: RecipeDefinition): string {
  return createHash('sha256').update(stableStringify(recipe), 'utf8').digest('hex')
}
