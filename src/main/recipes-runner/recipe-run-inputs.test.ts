import { describe, expect, it } from 'vitest'
import type { RecipeDefinition } from '../recipes'
import { validateRunInputs } from './recipe-run-inputs'

function recipeWithInputs(inputs: RecipeDefinition['inputs']): RecipeDefinition {
  return {
    schemaVersion: 1,
    id: 'probe-recipe',
    name: 'Probe',
    description: 'Probe fixture.',
    inputs,
    steps: [{ type: 'step', id: 'act', agentRef: 'engineering.implementer' }]
  }
}

describe('validateRunInputs', () => {
  it('đủ + đúng type → không issue', () => {
    const recipe = recipeWithInputs({
      task: { type: 'string', required: true },
      budget: { type: 'number' }
    })
    expect(validateRunInputs(recipe, { task: 'sửa login', budget: 3 })).toEqual([])
  })

  it('thiếu required → issue nêu tên field', () => {
    const recipe = recipeWithInputs({ task: { type: 'string', required: true } })
    const issues = validateRunInputs(recipe, {})
    expect(issues).toHaveLength(1)
    expect(issues[0]?.field).toBe('task')
    expect(issues[0]?.message).toMatch(/required/)
  })

  it('key lạ → issue, kể cả recipe không khai input nào', () => {
    expect(validateRunInputs(recipeWithInputs(undefined), { stray: 1 })).toHaveLength(1)
    const recipe = recipeWithInputs({ task: { type: 'string', required: true } })
    expect(validateRunInputs(recipe, { task: 'ok', stray: 1 })[0]?.field).toBe('stray')
  })

  it('sai type → issue theo từng loại', () => {
    const recipe = recipeWithInputs({
      s: { type: 'string', required: true },
      n: { type: 'number', required: true },
      b: { type: 'boolean', required: true },
      a: { type: 'artifact_ref', required: true }
    })
    const issues = validateRunInputs(recipe, { s: 1, n: 'x', b: 'yes', a: 42 })
    expect(issues.map((issue) => issue.field).sort()).toEqual(['a', 'b', 'n', 's'])
  })

  it('port json chấp nhận object/array/scalar/null', () => {
    const recipe = recipeWithInputs({ payload: { type: 'json', required: true } })
    for (const payload of [{ k: 1 }, [1, 2], 'text', 7, null]) {
      expect(validateRunInputs(recipe, { payload })).toEqual([])
    }
  })

  it('artifact_ref chỉ chấp nhận string', () => {
    const recipe = recipeWithInputs({ ref: { type: 'artifact_ref', required: true } })
    expect(validateRunInputs(recipe, { ref: 'art://x' })).toEqual([])
    expect(validateRunInputs(recipe, { ref: { url: 'x' } })).toHaveLength(1)
  })
})
