export const RECIPE_SCHEMA_VERSION = 1 as const
export const RECIPE_LIMITS = Object.freeze({
  maxNodes: 50,
  maxDepth: 8,
  maxRepeatIterations: 10,
  maxValueDepth: 16,
  maxValueNodes: 1000
})

export type RecipeValueType = 'string' | 'number' | 'boolean' | 'json' | 'artifact_ref'
export type RecipePort = { type: RecipeValueType; required?: boolean; description?: string }
export type RecipeInput = RecipePort
export type RecipeOutput = RecipePort
export type RecipeResult = RecipePort & { from: string }

export type RecipeNode =
  | {
      type: 'step'
      id: string
      agentRef: string
      prompt?: string
      inputs?: Record<string, unknown>
      inputTypes?: Record<string, RecipeValueType>
      outputs?: Record<string, RecipeOutput>
    }
  | { type: 'sequence'; id: string; steps: RecipeNode[] }
  | { type: 'parallel'; id: string; joinPolicy: 'all' | 'allSettled'; branches: RecipeNode[] }
  | {
      type: 'repeat'
      id: string
      maxIterations: number
      onMaxIterations: 'pause' | 'abort'
      stopCondition: Record<string, unknown>
      steps: RecipeNode[]
    }
  | {
      type: 'watch'
      id: string
      sourceRef: string
      event: string
      outputs?: Record<string, RecipeOutput>
      timeoutSeconds?: number
    }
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

export const NODE_KEYS: Record<RecipeNode['type'], readonly string[]> = {
  step: ['type', 'id', 'agentRef', 'prompt', 'inputs', 'inputTypes', 'outputs'],
  sequence: ['type', 'id', 'steps'],
  parallel: ['type', 'id', 'joinPolicy', 'branches'],
  repeat: ['type', 'id', 'maxIterations', 'onMaxIterations', 'stopCondition', 'steps'],
  watch: ['type', 'id', 'sourceRef', 'event', 'outputs', 'timeoutSeconds'],
  human_gate: ['type', 'id', 'authorityRef', 'prompt']
}
export const ID_PATTERN = /^[a-z][a-z0-9-]{1,62}$/
export const INPUT_REF_PATTERN = /^\$input\.([a-z][a-z0-9-]{1,62})$/
export const NODE_REF_PATTERN = /^\$node\.([a-z][a-z0-9-]{1,62})\.([a-z][a-z0-9-]{1,62})$/
export const VALUE_TYPES: readonly RecipeValueType[] = [
  'string',
  'number',
  'boolean',
  'json',
  'artifact_ref'
]

export type NodeInfo = {
  id: string
  type: RecipeNode['type']
  order: number
  path: string
  outputs: Record<string, RecipeOutput>
  parallelPath: Record<string, number>
  repeatPath: string[]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}
export function addIssue(issues: RecipeIssue[], code: string, path: string, message: string): void {
  issues.push({ code, path, message })
}
export function validatePorts(
  ports: unknown,
  path: string,
  issues: RecipeIssue[]
): Record<string, RecipePort> {
  if (ports === undefined) {
    return {}
  }
  if (!isRecord(ports)) {
    addIssue(issues, 'INVALID_PORT_MAP', path, 'Inputs/outputs phải là object.')
    return {}
  }
  const valid: Record<string, RecipePort> = {}
  for (const [name, port] of Object.entries(ports)) {
    const portPath = `${path}.${name}`
    if (!ID_PATTERN.test(name)) {
      addIssue(issues, 'INVALID_PORT_NAME', portPath, 'Tên port phải là slug chữ thường.')
    }
    if (!isRecord(port) || !VALUE_TYPES.includes(port.type as RecipeValueType)) {
      addIssue(issues, 'INVALID_PORT_TYPE', portPath, 'Port cần type hợp lệ.')
      continue
    }
    if (port.required !== undefined && typeof port.required !== 'boolean') {
      addIssue(issues, 'INVALID_PORT_REQUIRED', `${portPath}.required`, 'required phải là boolean.')
    }
    if (port.description !== undefined && typeof port.description !== 'string') {
      addIssue(
        issues,
        'INVALID_PORT_DESCRIPTION',
        `${portPath}.description`,
        'description phải là chuỗi.'
      )
    }
    for (const key of Object.keys(port)) {
      if (!['type', 'required', 'description'].includes(key)) {
        addIssue(
          issues,
          'UNKNOWN_PORT_FIELD',
          `${portPath}.${key}`,
          `Field port không được hỗ trợ: ${key}`
        )
      }
    }
    valid[name] = port as RecipePort
  }
  return valid
}
export function inferLiteralType(value: unknown): RecipeValueType | undefined {
  if (typeof value === 'string') {
    return 'string'
  }
  if (typeof value === 'number') {
    return 'number'
  }
  if (typeof value === 'boolean') {
    return 'boolean'
  }
  if (value === null || Array.isArray(value) || isRecord(value)) {
    return 'json'
  }
  return undefined
}
