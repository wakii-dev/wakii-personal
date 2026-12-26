/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
import { createHash } from 'node:crypto'
import { parseDocument } from 'yaml'
import {
  addIssue,
  ID_PATTERN,
  isRecord,
  NODE_KEYS,
  RECIPE_LIMITS,
  RECIPE_SCHEMA_VERSION,
  stableStringify,
  validatePorts,
  type NodeInfo,
  type RecipeDefinition,
  type RecipeIssue,
  type RecipeNode,
  type RecipeValueType,
  VALUE_TYPES
} from './recipe-schema'
import { validateRecipeScopes } from './recipe-scope'

export { RECIPE_SCHEMA_VERSION, RECIPE_LIMITS } from './recipe-schema'
export type {
  RecipeValueType,
  RecipePort,
  RecipeInput,
  RecipeOutput,
  RecipeResult,
  RecipeNode,
  RecipeDefinition,
  RecipeIssue
} from './recipe-schema'

export function validateRecipe(value: unknown): RecipeIssue[] {
  const issues: RecipeIssue[] = []
  if (!isRecord(value)) {
    return [{ code: 'RECIPE_NOT_OBJECT', path: '$', message: 'Recipe phải là object.' }]
  }

  const allowedRoot = ['schemaVersion', 'id', 'name', 'description', 'inputs', 'outputs', 'steps']
  for (const key of Object.keys(value)) {
    if (!allowedRoot.includes(key)) {
      addIssue(issues, 'UNKNOWN_FIELD', key, `Field không được hỗ trợ: ${key}`)
    }
  }
  if (value.schemaVersion !== RECIPE_SCHEMA_VERSION) {
    addIssue(issues, 'UNSUPPORTED_SCHEMA_VERSION', 'schemaVersion', 'Chỉ hỗ trợ schemaVersion: 1.')
  }
  if (typeof value.id !== 'string' || !ID_PATTERN.test(value.id)) {
    addIssue(issues, 'INVALID_RECIPE_ID', 'id', 'id phải là slug chữ thường, bắt đầu bằng chữ cái.')
  }
  if (typeof value.name !== 'string' || !value.name.trim()) {
    addIssue(issues, 'MISSING_NAME', 'name', 'name là bắt buộc.')
  }
  if (typeof value.description !== 'string' || !value.description.trim()) {
    addIssue(issues, 'MISSING_DESCRIPTION', 'description', 'description là bắt buộc.')
  }
  const inputs = validatePorts(value.inputs, 'inputs', issues)
  if (!Array.isArray(value.steps) || value.steps.length === 0) {
    addIssue(issues, 'EMPTY_STEPS', 'steps', 'Recipe phải có ít nhất một node.')
    return issues
  }

  const nodeIds = new Set<string>()
  const seenNodeObjects = new WeakSet<object>()
  const nodeInfo = new Map<string, NodeInfo>()
  let nodeCount = 0
  let nodeLimitReported = false
  let order = 0
  const reportNodeLimit = (path: string): void => {
    if (nodeLimitReported) {
      return
    }
    nodeLimitReported = true
    addIssue(
      issues,
      'NODE_LIMIT_EXCEEDED',
      path,
      `Recipe vượt quá ${RECIPE_LIMITS.maxNodes} nodes.`
    )
  }

  const visit = (
    node: unknown,
    path: string,
    depth: number,
    parallelPath: Record<string, number>,
    repeatPath: string[]
  ): void => {
    if (nodeCount >= RECIPE_LIMITS.maxNodes) {
      reportNodeLimit(path)
      return
    }
    nodeCount += 1
    if (depth > RECIPE_LIMITS.maxDepth) {
      addIssue(
        issues,
        'DEPTH_LIMIT_EXCEEDED',
        path,
        `Recipe vượt quá depth ${RECIPE_LIMITS.maxDepth}.`
      )
      return
    }
    if (!isRecord(node)) {
      addIssue(issues, 'UNKNOWN_NODE_TYPE', path, 'Node type không hợp lệ hoặc chưa được đăng ký.')
      return
    }
    if (seenNodeObjects.has(node)) {
      addIssue(
        issues,
        'REUSED_OR_CYCLIC_NODE',
        path,
        'Node object không được tái sử dụng hoặc tạo chu trình.'
      )
      return
    }
    seenNodeObjects.add(node)
    if (typeof node.type !== 'string' || !Object.hasOwn(NODE_KEYS, node.type)) {
      addIssue(issues, 'UNKNOWN_NODE_TYPE', path, 'Node type không hợp lệ hoặc chưa được đăng ký.')
      return
    }
    const type = node.type as RecipeNode['type']
    for (const key of Object.keys(node)) {
      if (!NODE_KEYS[type].includes(key)) {
        addIssue(
          issues,
          'UNKNOWN_NODE_FIELD',
          `${path}.${key}`,
          `Field không hợp lệ cho node ${type}.`
        )
      }
    }
    const validId = typeof node.id === 'string' && ID_PATTERN.test(node.id)
    const uniqueId = validId && !nodeIds.has(node.id as string)
    if (!validId) {
      addIssue(issues, 'INVALID_NODE_ID', `${path}.id`, 'Node id phải là slug chữ thường.')
    } else if (!uniqueId) {
      addIssue(issues, 'DUPLICATE_NODE_ID', `${path}.id`, `Node id bị trùng: ${node.id}`)
    } else {
      nodeIds.add(node.id as string)
    }

    const outputPorts =
      type === 'step' || type === 'watch'
        ? validatePorts(node.outputs, `${path}.outputs`, issues)
        : {}
    if (uniqueId) {
      nodeInfo.set(node.id as string, {
        id: node.id as string,
        type,
        order: order++,
        path,
        outputs: outputPorts,
        parallelPath: { ...parallelPath },
        repeatPath: [...repeatPath]
      })
    }
    if (type === 'step') {
      if (typeof node.agentRef !== 'string' || !node.agentRef.trim()) {
        addIssue(issues, 'MISSING_AGENT_REF', `${path}.agentRef`, 'step cần agentRef.')
      }
      if (node.prompt !== undefined && typeof node.prompt !== 'string') {
        addIssue(issues, 'INVALID_STEP_PROMPT', `${path}.prompt`, 'prompt phải là chuỗi.')
      }
      if (node.inputs !== undefined && !isRecord(node.inputs)) {
        addIssue(issues, 'INVALID_STEP_INPUTS', `${path}.inputs`, 'inputs phải là object.')
      }
      if (node.inputTypes !== undefined) {
        if (!isRecord(node.inputTypes)) {
          addIssue(
            issues,
            'INVALID_STEP_INPUT_TYPES',
            `${path}.inputTypes`,
            'inputTypes phải là object.'
          )
        } else {
          for (const [name, inputType] of Object.entries(node.inputTypes)) {
            if (!VALUE_TYPES.includes(inputType as RecipeValueType)) {
              addIssue(
                issues,
                'INVALID_STEP_INPUT_TYPE',
                `${path}.inputTypes.${name}`,
                'inputTypes chứa type không hợp lệ.'
              )
            }
            if (!isRecord(node.inputs) || !Object.hasOwn(node.inputs, name)) {
              addIssue(
                issues,
                'INPUT_TYPE_WITHOUT_VALUE',
                `${path}.inputTypes.${name}`,
                'inputTypes khai báo nhưng inputs không có giá trị tương ứng.'
              )
            }
          }
        }
      }
    }
    if (type === 'watch') {
      if (
        typeof node.sourceRef !== 'string' ||
        !node.sourceRef.trim() ||
        typeof node.event !== 'string' ||
        !node.event.trim()
      ) {
        addIssue(issues, 'INVALID_WATCH', path, 'watch cần sourceRef và event.')
      }
      if (
        node.timeoutSeconds !== undefined &&
        (!Number.isInteger(node.timeoutSeconds) || Number(node.timeoutSeconds) < 1)
      ) {
        addIssue(
          issues,
          'INVALID_WATCH_TIMEOUT',
          `${path}.timeoutSeconds`,
          'timeoutSeconds phải là số nguyên dương.'
        )
      }
    }
    if (
      type === 'human_gate' &&
      (typeof node.authorityRef !== 'string' ||
        !node.authorityRef.trim() ||
        typeof node.prompt !== 'string' ||
        !node.prompt.trim())
    ) {
      addIssue(issues, 'INVALID_HUMAN_GATE', path, 'human_gate cần authorityRef và prompt.')
    }
    if (type === 'parallel' && !['all', 'allSettled'].includes(String(node.joinPolicy))) {
      addIssue(
        issues,
        'INVALID_JOIN_POLICY',
        `${path}.joinPolicy`,
        'joinPolicy phải là all hoặc allSettled.'
      )
    }
    if (type === 'repeat') {
      if (
        !Number.isInteger(node.maxIterations) ||
        Number(node.maxIterations) < 1 ||
        Number(node.maxIterations) > RECIPE_LIMITS.maxRepeatIterations
      ) {
        addIssue(
          issues,
          'INVALID_REPEAT_BUDGET',
          `${path}.maxIterations`,
          `maxIterations phải là số nguyên từ 1 đến ${RECIPE_LIMITS.maxRepeatIterations}.`
        )
      }
      if (!['pause', 'abort'].includes(String(node.onMaxIterations))) {
        addIssue(
          issues,
          'INVALID_REPEAT_POLICY',
          `${path}.onMaxIterations`,
          'onMaxIterations phải là pause hoặc abort.'
        )
      }
      if (!isRecord(node.stopCondition) || Object.keys(node.stopCondition).length === 0) {
        addIssue(
          issues,
          'MISSING_STOP_CONDITION',
          `${path}.stopCondition`,
          'repeat cần stopCondition không rỗng.'
        )
      }
    }
    const children =
      type === 'sequence' || type === 'repeat'
        ? node.steps
        : type === 'parallel'
          ? node.branches
          : undefined
    if (children !== undefined) {
      const childKey = type === 'parallel' ? 'branches' : 'steps'
      if (!Array.isArray(children) || children.length === 0) {
        addIssue(
          issues,
          'EMPTY_CONTAINER',
          `${path}.${childKey}`,
          'Container phải có ít nhất một child node.'
        )
      } else {
        for (let index = 0; index < children.length; index += 1) {
          if (nodeCount >= RECIPE_LIMITS.maxNodes) {
            reportNodeLimit(`${path}.${childKey}[${index}]`)
            break
          }
          const nextParallelPath =
            type === 'parallel' && typeof node.id === 'string'
              ? { ...parallelPath, [node.id]: index }
              : parallelPath
          const nextRepeatPath =
            type === 'repeat' && typeof node.id === 'string' ? [...repeatPath, node.id] : repeatPath
          visit(
            children[index],
            `${path}.${childKey}[${index}]`,
            depth + 1,
            nextParallelPath,
            nextRepeatPath
          )
        }
      }
    }
    if (type === 'repeat' && uniqueId) {
      const repeatInfo = nodeInfo.get(node.id as string)
      if (repeatInfo) {
        repeatInfo.order = order
        repeatInfo.repeatPath = [...repeatPath, node.id as string]
      }
    }
  }
  for (let index = 0; index < value.steps.length; index += 1) {
    if (nodeCount >= RECIPE_LIMITS.maxNodes) {
      reportNodeLimit(`steps[${index}]`)
      break
    }
    visit(value.steps[index], `steps[${index}]`, 1, {}, [])
  }

  validateRecipeScopes({ issues, steps: value.steps, outputs: value.outputs, inputs, nodeInfo })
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
    throw new Error(
      issues.map((issue) => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n')
    )
  }
  return value as RecipeDefinition
}

export function recipeContentHash(recipe: RecipeDefinition): string {
  return createHash('sha256').update(stableStringify(recipe), 'utf8').digest('hex')
}
