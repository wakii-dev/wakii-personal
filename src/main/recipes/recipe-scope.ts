/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
import {
  addIssue,
  ID_PATTERN,
  inferLiteralType,
  INPUT_REF_PATTERN,
  isRecord,
  NODE_REF_PATTERN,
  type NodeInfo,
  type RecipeIssue,
  type RecipeNode,
  type RecipePort,
  type RecipeValueType,
  VALUE_TYPES
} from './recipe-schema'
import { RECIPE_LIMITS } from './recipe-schema'

export function validateRecipeScopes(options: {
  issues: RecipeIssue[]
  steps: RecipeNode[]
  outputs: unknown
  inputs: Record<string, RecipePort>
  nodeInfo: Map<string, NodeInfo>
}): void {
  const { issues, inputs, nodeInfo } = options

  const validateReference = (
    reference: string,
    path: string,
    owner?: NodeInfo,
    expectedType?: RecipeValueType
  ): void => {
    const inputMatch = INPUT_REF_PATTERN.exec(reference)
    if (inputMatch) {
      const port = inputs[inputMatch[1]]
      if (!port) {
        addIssue(issues, 'UNKNOWN_INPUT_REFERENCE', path, `Input không tồn tại: ${inputMatch[1]}`)
      } else if (expectedType && port.type !== expectedType) {
        addIssue(
          issues,
          'REFERENCE_TYPE_MISMATCH',
          path,
          `Input type ${port.type} không khớp với expected type ${expectedType}.`
        )
      }
      return
    }
    const nodeMatch = NODE_REF_PATTERN.exec(reference)
    if (!nodeMatch) {
      addIssue(issues, 'INVALID_REFERENCE', path, `Reference không hợp lệ: ${reference}`)
      return
    }
    const source = nodeInfo.get(nodeMatch[1])
    if (!source) {
      addIssue(issues, 'UNKNOWN_NODE_REFERENCE', path, `Node không tồn tại: ${nodeMatch[1]}`)
      return
    }
    const output = source.outputs[nodeMatch[2]]
    if (!output) {
      addIssue(
        issues,
        'UNKNOWN_NODE_OUTPUT_REFERENCE',
        path,
        `Node ${nodeMatch[1]} không khai báo output ${nodeMatch[2]}.`
      )
      return
    }
    if (owner) {
      if (source.order >= owner.order) {
        addIssue(
          issues,
          'FORWARD_NODE_REFERENCE',
          path,
          'Node chỉ được tham chiếu output của node đứng trước trong cùng luồng tuần tự.'
        )
      }
      for (const [parallelId, branchIndex] of Object.entries(source.parallelPath)) {
        if (owner.parallelPath[parallelId] !== branchIndex) {
          addIssue(
            issues,
            'PARALLEL_SCOPE_REFERENCE',
            path,
            'Không thể tham chiếu output xuyên giữa các nhánh parallel hoặc ra ngoài parallel container.'
          )
        }
      }
      for (const repeatId of source.repeatPath) {
        if (!owner.repeatPath.includes(repeatId)) {
          addIssue(
            issues,
            'REPEAT_SCOPE_REFERENCE',
            path,
            'Không thể tham chiếu output từ bên trong repeat ra ngoài repeat container.'
          )
        }
      }
    }
    if (expectedType && output.type !== expectedType) {
      addIssue(
        issues,
        'REFERENCE_TYPE_MISMATCH',
        path,
        `Output type ${output.type} không khớp với expected type ${expectedType}.`
      )
    }
  }

  const validateRecipeResults = (results: unknown): void => {
    if (results === undefined) {
      return
    }
    if (!isRecord(results)) {
      addIssue(issues, 'INVALID_RECIPE_OUTPUTS', 'outputs', 'outputs phải là object.')
      return
    }
    for (const [name, result] of Object.entries(results)) {
      const resultPath = `outputs.${name}`
      if (!ID_PATTERN.test(name)) {
        addIssue(issues, 'INVALID_PORT_NAME', resultPath, 'Tên output phải là slug chữ thường.')
      }
      if (!isRecord(result)) {
        addIssue(issues, 'INVALID_RECIPE_OUTPUT', resultPath, 'Recipe output phải là object.')
        continue
      }
      for (const key of Object.keys(result)) {
        if (!['type', 'required', 'description', 'from'].includes(key)) {
          addIssue(
            issues,
            'UNKNOWN_PORT_FIELD',
            `${resultPath}.${key}`,
            `Field output không được hỗ trợ: ${key}`
          )
        }
      }
      if (!VALUE_TYPES.includes(result.type as RecipeValueType)) {
        addIssue(issues, 'INVALID_PORT_TYPE', resultPath, 'Recipe output cần type hợp lệ.')
      }
      if (result.required !== undefined && typeof result.required !== 'boolean') {
        addIssue(
          issues,
          'INVALID_PORT_REQUIRED',
          `${resultPath}.required`,
          'required phải là boolean.'
        )
      }
      if (result.description !== undefined && typeof result.description !== 'string') {
        addIssue(
          issues,
          'INVALID_PORT_DESCRIPTION',
          `${resultPath}.description`,
          'description phải là chuỗi.'
        )
      }
      if (typeof result.from !== 'string' || !NODE_REF_PATTERN.test(result.from)) {
        addIssue(
          issues,
          'INVALID_OUTPUT_BINDING',
          `${resultPath}.from`,
          'Recipe output cần from theo dạng $node.<node-id>.<output>.'
        )
        continue
      }
      validateReference(
        result.from,
        `${resultPath}.from`,
        undefined,
        result.type as RecipeValueType
      )
      const match = NODE_REF_PATTERN.exec(result.from)
      const source = match ? nodeInfo.get(match[1]) : undefined
      if (source && (Object.keys(source.parallelPath).length > 0 || source.repeatPath.length > 0)) {
        addIssue(
          issues,
          'RECIPE_OUTPUT_SCOPE',
          `${resultPath}.from`,
          'Recipe output không thể lấy trực tiếp từ node bên trong parallel hoặc repeat.'
        )
      }
    }
  }

  const activeValueObjects = new WeakSet<object>()
  let valueNodeCount = 0
  let valueLimitReported = false
  let valueWalkNodeCount = 0
  const walkValues = (
    current: unknown,
    path: string,
    owner?: NodeInfo,
    expectedTypes?: Record<string, RecipeValueType>,
    depth = 0
  ): void => {
    if (valueLimitReported) {
      return
    }
    valueNodeCount += 1
    if (valueNodeCount > RECIPE_LIMITS.maxValueNodes) {
      valueLimitReported = true
      addIssue(
        issues,
        'VALUE_NODE_LIMIT_EXCEEDED',
        path,
        `Recipe values exceed ${RECIPE_LIMITS.maxValueNodes} nodes.`
      )
      return
    }
    if (depth > RECIPE_LIMITS.maxValueDepth) {
      addIssue(
        issues,
        'VALUE_DEPTH_LIMIT_EXCEEDED',
        path,
        `Recipe values exceed depth ${RECIPE_LIMITS.maxValueDepth}.`
      )
      return
    }
    if (
      current === undefined ||
      typeof current === 'function' ||
      typeof current === 'symbol' ||
      typeof current === 'bigint' ||
      (typeof current === 'number' && !Number.isFinite(current)) ||
      (current !== null &&
        typeof current === 'object' &&
        !isRecord(current) &&
        !Array.isArray(current))
    ) {
      addIssue(
        issues,
        'INVALID_RECIPE_VALUE',
        path,
        'Recipe values must be finite JSON-compatible values or declared references.'
      )
      return
    }
    if (typeof current === 'string' && current.startsWith('$')) {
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
        for (const key in current) {
          if (valueLimitReported) {
            break
          }
          if (!Object.hasOwn(current, key)) {
            continue
          }
          const item = current[key]
          const itemPath = `${path}.${key}`
          const expected = expectedTypes?.[key]
          if (typeof item === 'string' && item.startsWith('$')) {
            validateReference(item, itemPath, owner, expected)
          } else {
            if (expected) {
              const actual = inferLiteralType(item)
              if (actual && actual !== expected) {
                addIssue(
                  issues,
                  'INPUT_LITERAL_TYPE_MISMATCH',
                  itemPath,
                  `Literal type ${actual} không khớp với expected type ${expected}.`
                )
              }
            }
            walkValues(item, itemPath, owner, undefined, depth + 1)
          }
        }
      } else {
        for (let index = 0; index < current.length; index += 1) {
          if (valueLimitReported) {
            break
          }
          walkValues(current[index], `${path}[${index}]`, owner, undefined, depth + 1)
        }
      }
      activeValueObjects.delete(current)
    }
  }
  const walkNodes = (nodes: unknown[], path: string): void => {
    for (let index = 0; index < nodes.length; index += 1) {
      if (valueWalkNodeCount >= RECIPE_LIMITS.maxNodes || valueLimitReported) {
        return
      }
      valueWalkNodeCount += 1
      const node = nodes[index]
      const nodePath = `${path}[${index}]`
      if (!isRecord(node)) {
        continue
      }
      const owner = typeof node.id === 'string' ? nodeInfo.get(node.id) : undefined
      if (isRecord(node.inputs)) {
        walkValues(
          node.inputs,
          `${nodePath}.inputs`,
          owner,
          isRecord(node.inputTypes)
            ? (node.inputTypes as Record<string, RecipeValueType>)
            : undefined
        )
      }
      if (node.type === 'repeat' && isRecord(node.stopCondition)) {
        walkValues(node.stopCondition, `${nodePath}.stopCondition`, owner)
      }
      if (node.type === 'sequence' || node.type === 'repeat') {
        if (Array.isArray(node.steps)) {
          walkNodes(node.steps, `${nodePath}.steps`)
        }
      }
      if (node.type === 'parallel' && Array.isArray(node.branches)) {
        walkNodes(node.branches, `${nodePath}.branches`)
      }
    }
  }
  validateRecipeResults(options.outputs)
  walkNodes(options.steps, 'steps')
}
