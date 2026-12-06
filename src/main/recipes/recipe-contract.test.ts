import { describe, expect, it } from 'vitest'
import { parseRecipeYaml, recipeContentHash, validateRecipe, type RecipeDefinition } from './recipe-contract'
import { createRecipeCatalog } from './recipe-catalog'

const validRecipe: RecipeDefinition = {
  schemaVersion: 1, id: 'sample-recipe', name: 'Sample Recipe', description: 'A minimal contract fixture.',
  inputs: { task: { type: 'string', required: true } },
  steps: [
    { type: 'step', id: 'inspect', agentRef: 'research.scout', inputs: { task: '$input.task' }, outputs: { summary: { type: 'string', required: true } } },
    { type: 'human_gate', id: 'approval', authorityRef: 'owner', prompt: 'Approve the proposed plan.' }
  ],
  outputs: { summary: { type: 'string', required: true } }
}

describe('Recipe R0 contract', () => {
  it('accepts a valid typed recipe tree', () => { expect(validateRecipe(validRecipe)).toEqual([]) })
  it('rejects unknown node types', () => {
    const invalid = { ...validRecipe, steps: [{ type: 'shell', id: 'run', command: 'rm -rf /' }] }
    expect(validateRecipe(invalid).map((issue) => issue.code)).toContain('UNKNOWN_NODE_TYPE')
  })
  it('rejects duplicate node identifiers', () => {
    const invalid = { ...validRecipe, steps: [validRecipe.steps[0], { type: 'human_gate', id: 'inspect', authorityRef: 'owner', prompt: 'Approve.' }] }
    expect(validateRecipe(invalid).some((issue) => issue.code === 'DUPLICATE_NODE_ID')).toBe(true)
  })
  it('rejects unresolved references', () => {
    const invalid = { ...validRecipe, steps: [{ type: 'step', id: 'inspect', agentRef: 'research.scout', inputs: { a: '$input.not-declared', b: '$node.not-present.output' } }] }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('UNKNOWN_INPUT_REFERENCE'); expect(codes).toContain('UNKNOWN_NODE_REFERENCE')
  })
  it('enforces bounded repeat', () => {
    const invalid = { ...validRecipe, steps: [{ type: 'repeat', id: 'loop', maxIterations: 999, onMaxIterations: 'continue', stopCondition: {}, steps: [{ type: 'step', id: 'work', agentRef: 'engineering.implementer' }] }] }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('INVALID_REPEAT_BUDGET'); expect(codes).toContain('INVALID_REPEAT_POLICY'); expect(codes).toContain('MISSING_STOP_CONDITION')
  })
  it('parses YAML and rejects malformed contracts', () => {
    const yaml = ['schemaVersion: 1','id: yaml-sample','name: YAML Sample','description: YAML fixture','steps:','  - type: step','    id: inspect','    agentRef: research.scout'].join('\n')
    expect(parseRecipeYaml(yaml).id).toBe('yaml-sample'); expect(() => parseRecipeYaml('schemaVersion: [')).toThrow()
  })
  it('hashes canonically and pins catalog entries', () => {
    const hash = recipeContentHash(validRecipe); expect(hash).toMatch(/^[a-f0-9]{64}$/)
    const catalog = createRecipeCatalog([{ recipe: validRecipe, contentHash: hash, source: 'bundled' }])
    expect(catalog.get('sample-recipe')?.contentHash).toBe(hash)
    expect(() => catalog.register({ recipe: validRecipe, contentHash: hash, source: 'project' })).toThrow('Duplicate recipe id')
    expect(() => createRecipeCatalog([{ recipe: validRecipe, contentHash: 'bad', source: 'bundled' }])).toThrow('hash mismatch')
  })
})