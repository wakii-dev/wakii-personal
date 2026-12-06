import { createHash } from 'node:crypto'
import { parseDocument } from 'yaml'

export const RECIPE_SCHEMA_VERSION = 1 as const
export const RECIPE_LIMITS = Object.freeze({ maxNodes: 50, maxDepth: 8, maxRepeatIterations: 10, maxValueDepth: 16, maxValueNodes: 1000 })

export type RecipeValueType = 'string' | 'number' | 'boolean' | 'json' | 'artifact_ref'
export type RecipePort = { type: RecipeValueType; required?: boolean; description?: string }
export type RecipeInput = RecipePort
export type RecipeOutput = RecipePort
export type RecipeResult = RecipePort & { from: string }

export type RecipeNode =
  | { type: 'step'; id: string; agentRef: string; prompt?: string; inputs?: Record<string, unknown>; inputTypes?: Record<string, RecipeValueType>; outputs?: Record<string, RecipeOutput> }
  | { type: 'sequence'; id: string; steps: RecipeNode[] }
  | { type: 'parallel'; id: string; joinPolicy: 'all' | 'allSettled'; branches: RecipeNode[] }
  | { type: 'repeat'; id: string; maxIterations: number; onMaxIterations: 'pause' | 'abort'; stopCondition: Record<string, unknown>; steps: RecipeNode[] }
  | { type: 'watch'; id: string; sourceRef: string; event: string; outputs?: Record<string, RecipeOutput>; timeoutSeconds?: number }
  | { type: 'human_gate'; id: string; authorityRef: string; prompt: string }

export type RecipeDefinition = {
  schemaVersion: 1
  id: string
  name: string
  description: string
  inputs?: Record<string, RecipeInput>
  outputs?: Record<string, RecipeResult>
  steps: RecipeNode[]
}

export type RecipeIssue = { code: string; path: string; message: string }

const NODE_KEYS: Record<RecipeNode['type'], readonly string[]> = {
  step: ['type', 'id', 'agentRef', 'prompt', 'inputs', 'inputTypes', 'outputs'],
  sequence: ['type', 'id', 'steps'],
  parallel: ['type', 'id', 'joinPolicy', 'branches'],
  repeat: ['type', 'id', 'maxIterations', 'onMaxIterations', 'stopCondition', 'steps'],
  watch: ['type', 'id', 'sourceRef', 'event', 'outputs', 'timeoutSeconds'],
  human_gate: ['type', 'id', 'authorityRef', 'prompt']
}
const ID_PATTERN = /^[a-z][a-z0-9-]{1,62}$/
const INPUT_REF_PATTERN = /^\$input\.([a-z][a-z0-9-]{1,62})$/
const NODE_REF_PATTERN = /^\$node\.([a-z][a-z0-9-]{1,62})\.([a-z][a-z0-9-]{1,62})$/
const VALUE_TYPES: readonly RecipeValueType[] = ['string', 'number', 'boolean', 'json', 'artifact_ref']

type NodeInfo = { id: string; type: RecipeNode['type']; order: number; path: string; outputs: Record<string, RecipeOutput>; parallelPath: Record<string, number>; repeatPath: string[] }

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (isRecord(value)) return `{${Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  return JSON.stringify(value) ?? 'null'
}
function addIssue(issues: RecipeIssue[], code: string, path: string, message: string): void {
  issues.push({ code, path, message })
}
function validatePorts(ports: unknown, path: string, issues: RecipeIssue[]): Record<string, RecipePort> {
  if (ports === undefined) return {}
  if (!isRecord(ports)) {
    addIssue(issues, 'INVALID_PORT_MAP', path, 'Inputs/outputs phải là object.')
    return {}
  }
  const valid: Record<string, RecipePort> = {}
  for (const [name, port] of Object.entries(ports)) {
    const portPath = `${path}.${name}`
    if (!ID_PATTERN.test(name)) addIssue(issues, 'INVALID_PORT_NAME', portPath, 'Tên port phải là slug chữ thường.')
    if (!isRecord(port) || !VALUE_TYPES.includes(port.type as RecipeValueType)) {
      addIssue(issues, 'INVALID_PORT_TYPE', portPath, 'Port cần type hợp lệ.')
      continue
    }
    if (port.required !== undefined && typeof port.required !== 'boolean') addIssue(issues, 'INVALID_PORT_REQUIRED', `${portPath}.required`, 'required phải là boolean.')
    if (port.description !== undefined && typeof port.description !== 'string') addIssue(issues, 'INVALID_PORT_DESCRIPTION', `${portPath}.description`, 'description phải là chuỗi.')
    for (const key of Object.keys(port)) if (!['type', 'required', 'description'].includes(key)) addIssue(issues, 'UNKNOWN_PORT_FIELD', `${portPath}.${key}`, `Field port không được hỗ trợ: ${key}`)
    valid[name] = port as RecipePort
  }
  return valid
}
function inferLiteralType(value: unknown): RecipeValueType | undefined {
  if (typeof value === 'string') return 'string'
  if (typeof value === 'number') return 'number'
  if (typeof value === 'boolean') return 'boolean'
  if (value === null || Array.isArray(value) || isRecord(value)) return 'json'
  return undefined
}

export function validateRecipe(value: unknown): RecipeIssue[] {
  const issues: RecipeIssue[] = []
  if (!isRecord(value)) return [{ code: 'RECIPE_NOT_OBJECT', path: '$', message: 'Recipe phải là object.' }]

  const allowedRoot = ['schemaVersion', 'id', 'name', 'description', 'inputs', 'outputs', 'steps']
  for (const key of Object.keys(value)) if (!allowedRoot.includes(key)) addIssue(issues, 'UNKNOWN_FIELD', key, `Field không được hỗ trợ: ${key}`)
  if (value.schemaVersion !== RECIPE_SCHEMA_VERSION) addIssue(issues, 'UNSUPPORTED_SCHEMA_VERSION', 'schemaVersion', 'Chỉ hỗ trợ schemaVersion: 1.')
  if (typeof value.id !== 'string' || !ID_PATTERN.test(value.id)) addIssue(issues, 'INVALID_RECIPE_ID', 'id', 'id phải là slug chữ thường, bắt đầu bằng chữ cái.')
  if (typeof value.name !== 'string' || !value.name.trim()) addIssue(issues, 'MISSING_NAME', 'name', 'name là bắt buộc.')
  if (typeof value.description !== 'string' || !value.description.trim()) addIssue(issues, 'MISSING_DESCRIPTION', 'description', 'description là bắt buộc.')
  const inputs = validatePorts(value.inputs, 'inputs', issues)
  if (!Array.isArray(value.steps) || value.steps.length === 0) {
    addIssue(issues, 'EMPTY_STEPS', 'steps', 'Recipe phải có ít nhất một node.')
    return issues
  }

  const nodeIds = new Set<string>()
  const seenNodeObjects = new WeakSet<object>()
  const nodeInfo = new Map<string, NodeInfo>()
  let nodeCount = 0
  let order = 0

  const visit = (node: unknown, path: string, depth: number, parallelPath: Record<string, number>, repeatPath: string[]): void => {
    nodeCount += 1
    if (nodeCount > RECIPE_LIMITS.maxNodes) { addIssue(issues, 'NODE_LIMIT_EXCEEDED', path, `Recipe vượt quá ${RECIPE_LIMITS.maxNodes} nodes.`); return }
    if (depth > RECIPE_LIMITS.maxDepth) { addIssue(issues, 'DEPTH_LIMIT_EXCEEDED', path, `Recipe vượt quá depth ${RECIPE_LIMITS.maxDepth}.`); return }
    if (!isRecord(node)) {
      addIssue(issues, 'UNKNOWN_NODE_TYPE', path, 'Node type không hợp lệ hoặc chưa được đăng ký.')
      return
    }
    if (seenNodeObjects.has(node)) {
      addIssue(issues, 'REUSED_OR_CYCLIC_NODE', path, 'Node object không được tái sử dụng hoặc tạo chu trình.')
      return
    }
    seenNodeObjects.add(node)
    if (typeof node.type !== 'string' || !Object.hasOwn(NODE_KEYS, node.type)) {
      addIssue(issues, 'UNKNOWN_NODE_TYPE', path, 'Node type không hợp lệ hoặc chưa được đăng ký.')
      return
    }
    const type = node.type as RecipeNode['type']
    for (const key of Object.keys(node)) if (!NODE_KEYS[type].includes(key)) addIssue(issues, 'UNKNOWN_NODE_FIELD', `${path}.${key}`, `Field không hợp lệ cho node ${type}.`)
    const validId = typeof node.id === 'string' && ID_PATTERN.test(node.id)
    const uniqueId = validId && !nodeIds.has(node.id as string)
    if (!validId) addIssue(issues, 'INVALID_NODE_ID', `${path}.id`, 'Node id phải là slug chữ thường.')
    else if (!uniqueId) addIssue(issues, 'DUPLICATE_NODE_ID', `${path}.id`, `Node id bị trùng: ${node.id}`)
    else nodeIds.add(node.id as string)

    const outputPorts = type === 'step' || type === 'watch' ? validatePorts(node.outputs, `${path}.outputs`, issues) : {}
    if (uniqueId) {
      nodeInfo.set(node.id as string, { id: node.id as string, type, order: order++, path, outputs: outputPorts, parallelPath: { ...parallelPath }, repeatPath: [...repeatPath] })
    }
    if (type === 'step') {
      if (typeof node.agentRef !== 'string' || !node.agentRef.trim()) addIssue(issues, 'MISSING_AGENT_REF', `${path}.agentRef`, 'step cần agentRef.')
      if (node.prompt !== undefined && typeof node.prompt !== 'string') addIssue(issues, 'INVALID_STEP_PROMPT', `${path}.prompt`, 'prompt phải là chuỗi.')
      if (node.inputs !== undefined && !isRecord(node.inputs)) addIssue(issues, 'INVALID_STEP_INPUTS', `${path}.inputs`, 'inputs phải là object.')
      if (node.inputTypes !== undefined) {
        if (!isRecord(node.inputTypes)) addIssue(issues, 'INVALID_STEP_INPUT_TYPES', `${path}.inputTypes`, 'inputTypes phải là object.')
        else for (const [name, inputType] of Object.entries(node.inputTypes)) {
          if (!VALUE_TYPES.includes(inputType as RecipeValueType)) addIssue(issues, 'INVALID_STEP_INPUT_TYPE', `${path}.inputTypes.${name}`, 'inputTypes chứa type không hợp lệ.')
          if (!isRecord(node.inputs) || !Object.hasOwn(node.inputs, name)) addIssue(issues, 'INPUT_TYPE_WITHOUT_VALUE', `${path}.inputTypes.${name}`, 'inputTypes khai báo nhưng inputs không có giá trị tương ứng.')
        }
      }
    }
    if (type === 'watch') {
      if (typeof node.sourceRef !== 'string' || !node.sourceRef.trim() || typeof node.event !== 'string' || !node.event.trim()) addIssue(issues, 'INVALID_WATCH', path, 'watch cần sourceRef và event.')
      if (node.timeoutSeconds !== undefined && (!Number.isInteger(node.timeoutSeconds) || Number(node.timeoutSeconds) < 1)) addIssue(issues, 'INVALID_WATCH_TIMEOUT', `${path}.timeoutSeconds`, 'timeoutSeconds phải là số nguyên dương.')
    }
    if (type === 'human_gate' && (typeof node.authorityRef !== 'string' || !node.authorityRef.trim() || typeof node.prompt !== 'string' || !node.prompt.trim())) addIssue(issues, 'INVALID_HUMAN_GATE', path, 'human_gate cần authorityRef và prompt.')
    if (type === 'parallel' && !['all', 'allSettled'].includes(String(node.joinPolicy))) addIssue(issues, 'INVALID_JOIN_POLICY', `${path}.joinPolicy`, 'joinPolicy phải là all, allSettled hoặc any.')
    if (type === 'repeat') {
      if (!Number.isInteger(node.maxIterations) || Number(node.maxIterations) < 1 || Number(node.maxIterations) > RECIPE_LIMITS.maxRepeatIterations) addIssue(issues, 'INVALID_REPEAT_BUDGET', `${path}.maxIterations`, `maxIterations phải là số nguyên từ 1 đến ${RECIPE_LIMITS.maxRepeatIterations}.`)
      if (!['pause', 'abort'].includes(String(node.onMaxIterations))) addIssue(issues, 'INVALID_REPEAT_POLICY', `${path}.onMaxIterations`, 'onMaxIterations phải là pause hoặc abort.')
      if (!isRecord(node.stopCondition) || Object.keys(node.stopCondition).length === 0) addIssue(issues, 'MISSING_STOP_CONDITION', `${path}.stopCondition`, 'repeat cần stopCondition không rỗng.')
    }
    const children = type === 'sequence' || type === 'repeat' ? node.steps : type === 'parallel' ? node.branches : undefined
    if (children !== undefined) {
      const childKey = type === 'parallel' ? 'branches' : 'steps'
      if (!Array.isArray(children) || children.length === 0) addIssue(issues, 'EMPTY_CONTAINER', `${path}.${childKey}`, 'Container phải có ít nhất một child node.')
      else children.forEach((child, index) => {
        const nextParallelPath = type === 'parallel' && typeof node.id === 'string' ? { ...parallelPath, [node.id]: index } : parallelPath
        const nextRepeatPath = type === 'repeat' && typeof node.id === 'string' ? [...repeatPath, node.id] : repeatPath
        visit(child, `${path}.${childKey}[${index}]`, depth + 1, nextParallelPath, nextRepeatPath)
      })
    }
    if (type === 'repeat' && uniqueId) {
      const repeatInfo = nodeInfo.get(node.id as string)
      if (repeatInfo) {
        repeatInfo.order = order
        repeatInfo.repeatPath = [...repeatPath, node.id as string]
      }
    }
  }
  value.steps.forEach((node, index) => visit(node, `steps[${index}]`, 1, {}, []))

  const validateReference = (reference: string, path: string, owner?: NodeInfo, expectedType?: RecipeValueType): void => {
    const inputMatch = INPUT_REF_PATTERN.exec(reference)
    if (inputMatch) {
      const port = inputs[inputMatch[1]]
      if (!port) addIssue(issues, 'UNKNOWN_INPUT_REFERENCE', path, `Input không tồn tại: ${inputMatch[1]}`)
      else if (expectedType && port.type !== expectedType) addIssue(issues, 'REFERENCE_TYPE_MISMATCH', path, `Input type ${port.type} không khớp với expected type ${expectedType}.`)
      return
    }
    const nodeMatch = NODE_REF_PATTERN.exec(reference)
    if (!nodeMatch) { addIssue(issues, 'INVALID_REFERENCE', path, `Reference không hợp lệ: ${reference}`); return }
    const source = nodeInfo.get(nodeMatch[1])
    if (!source) { addIssue(issues, 'UNKNOWN_NODE_REFERENCE', path, `Node không tồn tại: ${nodeMatch[1]}`); return }
    const output = source.outputs[nodeMatch[2]]
    if (!output) { addIssue(issues, 'UNKNOWN_NODE_OUTPUT_REFERENCE', path, `Node ${nodeMatch[1]} không khai báo output ${nodeMatch[2]}.`); return }
    if (owner) {
      if (source.order >= owner.order) addIssue(issues, 'FORWARD_NODE_REFERENCE', path, 'Node chỉ được tham chiếu output của node đứng trước trong cùng luồng tuần tự.')
      for (const [parallelId, branchIndex] of Object.entries(source.parallelPath)) {
        if (owner.parallelPath[parallelId] !== branchIndex) addIssue(issues, 'PARALLEL_SCOPE_REFERENCE', path, 'Không thể tham chiếu output xuyên giữa các nhánh parallel hoặc ra ngoài parallel container.')
      }
      for (const repeatId of source.repeatPath) {
        if (!owner.repeatPath.includes(repeatId)) addIssue(issues, 'REPEAT_SCOPE_REFERENCE', path, 'Không thể tham chiếu output từ bên trong repeat ra ngoài repeat container.')
      }
    }
    if (expectedType && output.type !== expectedType) addIssue(issues, 'REFERENCE_TYPE_MISMATCH', path, `Output type ${output.type} không khớp với expected type ${expectedType}.`)
  }

  const validateRecipeResults = (results: unknown): void => {
    if (results === undefined) return
    if (!isRecord(results)) {
      addIssue(issues, 'INVALID_RECIPE_OUTPUTS', 'outputs', 'outputs phải là object.')
      return
    }
    for (const [name, result] of Object.entries(results)) {
      const resultPath = `outputs.${name}`
      if (!ID_PATTERN.test(name)) addIssue(issues, 'INVALID_PORT_NAME', resultPath, 'Tên output phải là slug chữ thường.')
      if (!isRecord(result)) {
        addIssue(issues, 'INVALID_RECIPE_OUTPUT', resultPath, 'Recipe output phải là object.')
        continue
      }
      for (const key of Object.keys(result)) {
        if (!['type', 'required', 'description', 'from'].includes(key)) addIssue(issues, 'UNKNOWN_PORT_FIELD', `${resultPath}.${key}`, `Field output không được hỗ trợ: ${key}`)
      }
      if (!VALUE_TYPES.includes(result.type as RecipeValueType)) addIssue(issues, 'INVALID_PORT_TYPE', resultPath, 'Recipe output cần type hợp lệ.')
      if (result.required !== undefined && typeof result.required !== 'boolean') addIssue(issues, 'INVALID_PORT_REQUIRED', `${resultPath}.required`, 'required phải là boolean.')
      if (result.description !== undefined && typeof result.description !== 'string') addIssue(issues, 'INVALID_PORT_DESCRIPTION', `${resultPath}.description`, 'description phải là chuỗi.')
      if (typeof result.from !== 'string' || !NODE_REF_PATTERN.test(result.from)) {
        addIssue(issues, 'INVALID_OUTPUT_BINDING', `${resultPath}.from`, 'Recipe output cần from theo dạng $node.<node-id>.<output>.')
        continue
      }
      validateReference(result.from, `${resultPath}.from`, undefined, result.type as RecipeValueType)
      const match = NODE_REF_PATTERN.exec(result.from)
      const source = match ? nodeInfo.get(match[1]) : undefined
      if (source && (Object.keys(source.parallelPath).length > 0 || source.repeatPath.length > 0)) {
        addIssue(issues, 'RECIPE_OUTPUT_SCOPE', `${resultPath}.from`, 'Recipe output không thể lấy trực tiếp từ node bên trong parallel hoặc repeat.')
      }
    }
  }
  validateRecipeResults(value.outputs)

  const activeValueObjects = new WeakSet<object>()
  let valueNodeCount = 0
  let valueLimitReported = false
  const walkValues = (current: unknown, path: string, owner?: NodeInfo, expectedTypes?: Record<string, RecipeValueType>, depth = 0): void => {
    valueNodeCount += 1
    if (valueNodeCount > RECIPE_LIMITS.maxValueNodes) {
      if (!valueLimitReported) addIssue(issues, 'VALUE_NODE_LIMIT_EXCEEDED', path, `Recipe values exceed ${RECIPE_LIMITS.maxValueNodes} nodes.`)
      valueLimitReported = true
      return
    }
    if (depth > RECIPE_LIMITS.maxValueDepth) {
      addIssue(issues, 'VALUE_DEPTH_LIMIT_EXCEEDED', path, `Recipe values exceed depth ${RECIPE_LIMITS.maxValueDepth}.`)
      return
    }
    if (
      current === undefined ||
      typeof current === 'function' ||
      typeof current === 'symbol' ||
      typeof current === 'bigint' ||
      (typeof current === 'number' && !Number.isFinite(current)) ||
      (current !== null && typeof current === 'object' && !isRecord(current) && !Array.isArray(current))
    ) {
      addIssue(issues, 'INVALID_RECIPE_VALUE', path, 'Recipe values must be finite JSON-compatible values or declared references.')
      return
    }
    if (typeof current === 'string' && current.startsWith('
        addIssue(issues, 'CYCLIC_RECIPE_VALUE', path, 'Recipe values cannot contain object cycles.')
        return
      }
      activeValueObjects.add(current)
      if (isRecord(current)) {
        for (const [key, item] of Object.entries(current)) {
          const itemPath = `${path}.${key}`
          const expected = expectedTypes?.[key]
          if (typeof item === 'string' && item.startsWith('
  const walkNodes = (nodes: unknown[], path: string): void => {
    nodes.forEach((node, index) => {
      const nodePath = `${path}[${index}]`
      if (!isRecord(node)) return
      const owner = typeof node.id === 'string' ? nodeInfo.get(node.id) : undefined
      if (isRecord(node.inputs)) walkValues(node.inputs, `${nodePath}.inputs`, owner, isRecord(node.inputTypes) ? node.inputTypes as Record<string, RecipeValueType> : undefined)
      if (node.type === 'repeat' && isRecord(node.stopCondition)) walkValues(node.stopCondition, `${nodePath}.stopCondition`, owner)
      if (node.type === 'sequence' || node.type === 'repeat') { if (Array.isArray(node.steps)) walkNodes(node.steps, `${nodePath}.steps`) }
      if (node.type === 'parallel' && Array.isArray(node.branches)) walkNodes(node.branches, `${nodePath}.branches`)
    })
  }
  walkNodes(value.steps, 'steps')
  return issues
}

export function parseRecipeYaml(source: string): RecipeDefinition {
  const document = parseDocument(source, { uniqueKeys: true })
  if (document.errors.length > 0) throw new Error(document.errors.map((error) => error.message).join('; '))
  const value: unknown = document.toJS()
  const issues = validateRecipe(value)
  if (issues.length > 0) throw new Error(issues.map((issue) => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n'))
  return value as RecipeDefinition
}

export function recipeContentHash(recipe: RecipeDefinition): string {
  return createHash('sha256').update(stableStringify(recipe), 'utf8').digest('hex')
}
)) validateReference(item, itemPath, owner, expected)
          else {
            if (expected) {
              const actual = inferLiteralType(item)
              if (actual && actual !== expected) addIssue(issues, 'INPUT_LITERAL_TYPE_MISMATCH', itemPath, `Literal type ${actual} không khớp với expected type ${expected}.`)
            }
            walkValues(item, itemPath, owner, undefined, depth + 1)
          }
        }
      } else current.forEach((item, index) => walkValues(item, `${path}[${index}]`, owner, undefined, depth + 1))
      activeValueObjects.delete(current)
    }
  }
  const walkNodes = (nodes: unknown[], path: string): void => {
    nodes.forEach((node, index) => {
      const nodePath = `${path}[${index}]`
      if (!isRecord(node)) return
      const owner = typeof node.id === 'string' ? nodeInfo.get(node.id) : undefined
      if (isRecord(node.inputs)) walkValues(node.inputs, `${nodePath}.inputs`, owner, isRecord(node.inputTypes) ? node.inputTypes as Record<string, RecipeValueType> : undefined)
      if (node.type === 'repeat' && isRecord(node.stopCondition)) walkValues(node.stopCondition, `${nodePath}.stopCondition`, owner)
      if (node.type === 'sequence' || node.type === 'repeat') { if (Array.isArray(node.steps)) walkNodes(node.steps, `${nodePath}.steps`) }
      if (node.type === 'parallel' && Array.isArray(node.branches)) walkNodes(node.branches, `${nodePath}.branches`)
    })
  }
  walkNodes(value.steps, 'steps')
  return issues
}

export function parseRecipeYaml(source: string): RecipeDefinition {
  const document = parseDocument(source, { uniqueKeys: true })
  if (document.errors.length > 0) throw new Error(document.errors.map((error) => error.message).join('; '))
  const value: unknown = document.toJS()
  const issues = validateRecipe(value)
  if (issues.length > 0) throw new Error(issues.map((issue) => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n'))
  return value as RecipeDefinition
}

export function recipeContentHash(recipe: RecipeDefinition): string {
  return createHash('sha256').update(stableStringify(recipe), 'utf8').digest('hex')
}
)) {
      validateReference(current, path, owner)
      return
    }
    if (isRecord(current) || Array.isArray(current)) {
      if (activeValueObjects.has(current)) {
        addIssue(issues, 'CYCLIC_RECIPE_VALUE', path, 'Recipe values cannot contain object cycles.')
        return
      }
      activeValueObjects.add(current)
      if (isRecord(current)) {
        for (const [key, item] of Object.entries(current)) {
          const itemPath = `${path}.${key}`
          const expected = expectedTypes?.[key]
          if (typeof item === 'string' && item.startsWith('
  const walkNodes = (nodes: unknown[], path: string): void => {
    nodes.forEach((node, index) => {
      const nodePath = `${path}[${index}]`
      if (!isRecord(node)) return
      const owner = typeof node.id === 'string' ? nodeInfo.get(node.id) : undefined
      if (isRecord(node.inputs)) walkValues(node.inputs, `${nodePath}.inputs`, owner, isRecord(node.inputTypes) ? node.inputTypes as Record<string, RecipeValueType> : undefined)
      if (node.type === 'repeat' && isRecord(node.stopCondition)) walkValues(node.stopCondition, `${nodePath}.stopCondition`, owner)
      if (node.type === 'sequence' || node.type === 'repeat') { if (Array.isArray(node.steps)) walkNodes(node.steps, `${nodePath}.steps`) }
      if (node.type === 'parallel' && Array.isArray(node.branches)) walkNodes(node.branches, `${nodePath}.branches`)
    })
  }
  walkNodes(value.steps, 'steps')
  return issues
}

export function parseRecipeYaml(source: string): RecipeDefinition {
  const document = parseDocument(source, { uniqueKeys: true })
  if (document.errors.length > 0) throw new Error(document.errors.map((error) => error.message).join('; '))
  const value: unknown = document.toJS()
  const issues = validateRecipe(value)
  if (issues.length > 0) throw new Error(issues.map((issue) => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n'))
  return value as RecipeDefinition
}

export function recipeContentHash(recipe: RecipeDefinition): string {
  return createHash('sha256').update(stableStringify(recipe), 'utf8').digest('hex')
}
)) validateReference(item, itemPath, owner, expected)
          else {
            if (expected) {
              const actual = inferLiteralType(item)
              if (actual && actual !== expected) addIssue(issues, 'INPUT_LITERAL_TYPE_MISMATCH', itemPath, `Literal type ${actual} không khớp với expected type ${expected}.`)
            }
            walkValues(item, itemPath, owner, undefined, depth + 1)
          }
        }
      } else current.forEach((item, index) => walkValues(item, `${path}[${index}]`, owner, undefined, depth + 1))
      activeValueObjects.delete(current)
    }
  }
  const walkNodes = (nodes: unknown[], path: string): void => {
    nodes.forEach((node, index) => {
      const nodePath = `${path}[${index}]`
      if (!isRecord(node)) return
      const owner = typeof node.id === 'string' ? nodeInfo.get(node.id) : undefined
      if (isRecord(node.inputs)) walkValues(node.inputs, `${nodePath}.inputs`, owner, isRecord(node.inputTypes) ? node.inputTypes as Record<string, RecipeValueType> : undefined)
      if (node.type === 'repeat' && isRecord(node.stopCondition)) walkValues(node.stopCondition, `${nodePath}.stopCondition`, owner)
      if (node.type === 'sequence' || node.type === 'repeat') { if (Array.isArray(node.steps)) walkNodes(node.steps, `${nodePath}.steps`) }
      if (node.type === 'parallel' && Array.isArray(node.branches)) walkNodes(node.branches, `${nodePath}.branches`)
    })
  }
  walkNodes(value.steps, 'steps')
  return issues
}

export function parseRecipeYaml(source: string): RecipeDefinition {
  const document = parseDocument(source, { uniqueKeys: true })
  if (document.errors.length > 0) throw new Error(document.errors.map((error) => error.message).join('; '))
  const value: unknown = document.toJS()
  const issues = validateRecipe(value)
  if (issues.length > 0) throw new Error(issues.map((issue) => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n'))
  return value as RecipeDefinition
}

export function recipeContentHash(recipe: RecipeDefinition): string {
  return createHash('sha256').update(stableStringify(recipe), 'utf8').digest('hex')
}
