import type { RecipeDefinition, RecipeNode, RecipeValueType } from '../recipes'

export type StepNode = Extract<RecipeNode, { type: 'step' }>

const INPUT_REF = /^\$input\.([a-z][a-z0-9-]*)$/
const NODE_REF = /^\$node\.([a-z][a-z0-9-]*)\.([a-z][a-z0-9-]*)$/

/** Kiểm tra type runtime của một giá trị đã resolve/đưa vào. `json` nhận mọi giá trị
 *  JSON; `artifact_ref` runtime là string (R0 không fetch artifact — design §4.2). */
export function valueTypeMismatch(expected: RecipeValueType, value: unknown): string | null {
  switch (expected) {
    case 'string':
      return typeof value === 'string' ? null : `cần string, nhận ${describeKind(value)}`
    case 'artifact_ref':
      return typeof value === 'string'
        ? null
        : `cần artifact_ref (string), nhận ${describeKind(value)}`
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? null
        : `cần number, nhận ${describeKind(value)}`
    case 'boolean':
      return typeof value === 'boolean' ? null : `cần boolean, nhận ${describeKind(value)}`
    case 'json':
      return null
  }
}

function describeKind(value: unknown): string {
  if (value === null) {
    return 'null'
  }
  if (Array.isArray(value)) {
    return 'array'
  }
  return typeof value
}

/** Render giá trị thành chuỗi prompt: scalar as-is, object/array JSON stable (sort key đệ quy). */
export function stableValueToString(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (value === null || value === undefined) {
    return 'null'
  }
  return JSON.stringify(sortValueDeep(value))
}

function sortValueDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortValueDeep)
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([key, child]) => [key, sortValueDeep(child)])
    )
  }
  return value
}

/** Kho giá trị runtime: inputs đã validate + output các node đã settled.
 *  Ref chỉ nhận dạng nguyên vẹn `$input.x` / `$node.x.y` — không interpolation tự do. */
export class RecipeRunValueStore {
  readonly #inputs: Record<string, unknown>
  readonly #nodeOutputs = new Map<string, unknown>()

  constructor(inputs: Record<string, unknown>) {
    this.#inputs = inputs
  }

  setNodeOutput(nodeId: string, outputName: string, value: unknown): void {
    this.#nodeOutputs.set(`node:${nodeId}:${outputName}`, value)
  }

  resolveStepInputs(node: StepNode): Record<string, unknown> {
    const resolved: Record<string, unknown> = {}
    const declaredTypes = node.inputTypes ?? {}
    for (const [name, spec] of Object.entries(node.inputs ?? {})) {
      const value = this.#resolveRefValue(spec)
      const expected = declaredTypes[name]
      if (expected !== undefined) {
        const mismatch = valueTypeMismatch(expected, value)
        if (mismatch !== null) {
          throw new Error(`input "${name}" của step "${node.id}": ${mismatch}`)
        }
      }
      resolved[name] = value
    }
    return resolved
  }

  resolveRef(ref: string): unknown {
    return this.#resolveRefValue(ref)
  }

  #resolveRefValue(spec: unknown): unknown {
    if (typeof spec !== 'string') {
      return spec
    }
    const inputMatch = INPUT_REF.exec(spec)
    if (inputMatch !== null) {
      const name = inputMatch[1] as string
      if (!(name in this.#inputs)) {
        throw new Error(`$input.${name} chưa có giá trị runtime`)
      }
      return this.#inputs[name]
    }
    const nodeMatch = NODE_REF.exec(spec)
    if (nodeMatch !== null) {
      const key = `node:${nodeMatch[1] as string}:${nodeMatch[2] as string}`
      if (!this.#nodeOutputs.has(key)) {
        throw new Error(`${spec} chưa settled — runner không cho forward reference lúc runtime`)
      }
      return this.#nodeOutputs.get(key)
    }
    return spec
  }
}

/** Output tổng của run theo binding `from` — chỉ node đã settled mới có giá trị. */
export function resolveRecipeOutputs(
  recipe: RecipeDefinition,
  store: RecipeRunValueStore
): Record<string, unknown> {
  const outputs: Record<string, unknown> = {}
  for (const [name, binding] of Object.entries(recipe.outputs ?? {})) {
    try {
      outputs[name] = store.resolveRef(binding.from)
    } catch (error) {
      throw new Error(
        `recipe output "${name}" của "${recipe.id}": ${
          error instanceof Error ? error.message : String(error)
        }`
      )
    }
  }
  return outputs
}
