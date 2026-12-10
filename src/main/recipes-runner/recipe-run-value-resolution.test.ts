import { describe, expect, it } from 'vitest'
import type { RecipeDefinition } from '../recipes'
import {
  RecipeRunValueStore,
  resolveRecipeOutputs,
  stableValueToString,
  type StepNode
} from './recipe-run-value-resolution'

const stepNode = (id: string, extra: Partial<StepNode> = {}): StepNode => ({
  type: 'step',
  id,
  agentRef: 'a.b',
  ...extra
})

describe('RecipeRunValueStore.resolveStepInputs', () => {
  it('$input tra giá trị inputs đã validate', () => {
    const store = new RecipeRunValueStore({ task: 'fix login' })
    expect(store.resolveStepInputs(stepNode('act', { inputs: { task: '$input.task' } }))).toEqual({
      task: 'fix login'
    })
  })

  it('$node tra output node trước đã settled', () => {
    const store = new RecipeRunValueStore({})
    store.setNodeOutput('inspect', 'findings', 'đã thấy bug X')
    expect(
      store.resolveStepInputs(stepNode('act', { inputs: { finding: '$node.inspect.findings' } }))
    ).toEqual({ finding: 'đã thấy bug X' })
  })

  it('$node tới node chưa settled → lỗi rõ, không im lặng trả chuỗi gốc', () => {
    const store = new RecipeRunValueStore({})
    expect(() =>
      store.resolveStepInputs(stepNode('act', { inputs: { finding: '$node.inspect.findings' } }))
    ).toThrow(/chưa settled/)
  })

  it('giá trị literal đi nguyên — string/number/boolean/object/array', () => {
    const store = new RecipeRunValueStore({})
    expect(
      store.resolveStepInputs(
        stepNode('act', { inputs: { s: 'v', n: 1, b: true, o: { k: 1 }, a: [1, 2] } })
      )
    ).toEqual({ s: 'v', n: 1, b: true, o: { k: 1 }, a: [1, 2] })
  })

  it('inputTypes khai báo mà type giá trị lệch → lỗi', () => {
    const store = new RecipeRunValueStore({ count: 'không phải số' })
    expect(() =>
      store.resolveStepInputs(
        stepNode('act', { inputs: { n: '$input.count' }, inputTypes: { n: 'number' } })
      )
    ).toThrow(/number/)
    expect(() =>
      store.resolveStepInputs(stepNode('act', { inputs: { n: 5 }, inputTypes: { n: 'string' } }))
    ).toThrow(/string/)
  })

  it('inputTypes khớp thì qua; json chấp nhận mọi giá trị JSON', () => {
    const store = new RecipeRunValueStore({ payload: { deep: [1] } })
    expect(
      store.resolveStepInputs(
        stepNode('act', { inputs: { p: '$input.payload' }, inputTypes: { p: 'json' } })
      )
    ).toEqual({ p: { deep: [1] } })
  })

  it('artifact_ref chỉ nhận string', () => {
    const store = new RecipeRunValueStore({})
    expect(() =>
      store.resolveStepInputs(
        stepNode('act', { inputs: { r: 42 }, inputTypes: { r: 'artifact_ref' } })
      )
    ).toThrow(/artifact_ref/)
  })
})

describe('stableValueToString', () => {
  it('string giữ nguyên, scalar cast, null rõ ràng', () => {
    expect(stableValueToString('văn bản')).toBe('văn bản')
    expect(stableValueToString(7)).toBe('7')
    expect(stableValueToString(true)).toBe('true')
    expect(stableValueToString(null)).toBe('null')
  })
  it('object sort key đệ quy, array giữ thứ tự', () => {
    expect(stableValueToString({ b: 1, a: { z: 1, c: 2 } })).toBe('{"a":{"c":2,"z":1},"b":1}')
    expect(stableValueToString([{ b: 1, a: 2 }, 3])).toBe('[{"a":2,"b":1},3]')
  })
})

describe('resolveRecipeOutputs', () => {
  const recipe: RecipeDefinition = {
    schemaVersion: 1,
    id: 'out-recipe',
    name: 'Out',
    description: 'Probe.',
    steps: [stepNode('inspect')],
    outputs: { report: { type: 'string', from: '$node.inspect.summary', required: true } }
  }

  it('bind from $node lấy đúng output đã settled', () => {
    const store = new RecipeRunValueStore({})
    store.setNodeOutput('inspect', 'summary', 'done 2 file')
    expect(resolveRecipeOutputs(recipe, store)).toEqual({ report: 'done 2 file' })
  })

  it('thiếu output node → lỗi rõ', () => {
    const store = new RecipeRunValueStore({})
    expect(() => resolveRecipeOutputs(recipe, store)).toThrow(/report/)
  })

  it('recipe không khai outputs → map rỗng', () => {
    const recipeNoOutputs: RecipeDefinition = {
      schemaVersion: 1,
      id: 'bare',
      name: 'Bare',
      description: 'Probe.',
      steps: [stepNode('act')]
    }
    expect(resolveRecipeOutputs(recipeNoOutputs, new RecipeRunValueStore({}))).toEqual({})
  })
})
