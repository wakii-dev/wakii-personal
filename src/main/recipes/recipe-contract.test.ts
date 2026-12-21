import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020'
import { describe, expect, it } from 'vitest'
import {
  RECIPE_LIMITS,
  parseRecipeYaml,
  recipeContentHash,
  validateRecipe,
  type RecipeDefinition
} from './recipe-contract'
import { createRecipeCatalog } from './recipe-catalog'

const validRecipe: RecipeDefinition = {
  schemaVersion: 1,
  id: 'sample-recipe',
  name: 'Sample Recipe',
  description: 'A minimal contract fixture.',
  inputs: { task: { type: 'string', required: true } },
  steps: [
    {
      type: 'step',
      id: 'inspect',
      agentRef: 'research.scout',
      inputs: { task: '$input.task' },
      inputTypes: { task: 'string' },
      outputs: { summary: { type: 'string', required: true } }
    },
    {
      type: 'human_gate',
      id: 'approval',
      authorityRef: 'owner',
      prompt: 'Approve the proposed plan.'
    }
  ],
  outputs: { summary: { type: 'string', from: '$node.inspect.summary', required: true } }
}

describe('Recipe R0 contract', () => {
  it('accepts a valid typed recipe tree', () => {
    expect(validateRecipe(validRecipe)).toEqual([])
  })

  it('rejects unknown node types and unknown fields', () => {
    const invalid = { ...validRecipe, steps: [{ type: 'shell', id: 'run', command: 'rm -rf /' }] }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('UNKNOWN_NODE_TYPE')

    const unknownField = {
      ...validRecipe,
      steps: [
        {
          type: 'step',
          id: 'inspect',
          agentRef: 'research.scout',
          outputs: { summary: { type: 'string' } },
          shellCommand: 'not-allowed'
        }
      ]
    }
    expect(validateRecipe(unknownField).map((issue) => issue.code)).toContain('UNKNOWN_NODE_FIELD')
  })

  it('rejects duplicate node identifiers without replacing the first declaration', () => {
    const invalid = {
      ...validRecipe,
      steps: [
        validRecipe.steps[0],
        { type: 'human_gate', id: 'inspect', authorityRef: 'owner', prompt: 'Duplicate.' },
        {
          type: 'step',
          id: 'consumer',
          agentRef: 'research.scout',
          inputs: { value: '$node.inspect.summary' },
          inputTypes: { value: 'string' }
        }
      ]
    }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('DUPLICATE_NODE_ID')
    expect(codes).not.toContain('UNKNOWN_NODE_OUTPUT_REFERENCE')
  })

  it('rejects unresolved input and node references', () => {
    const invalid = {
      ...validRecipe,
      steps: [
        {
          type: 'step',
          id: 'inspect',
          agentRef: 'research.scout',
          inputs: {
            a: '$input.not-declared',
            b: '$node.not-present.output',
            nested: ['$node.also-missing.output']
          }
        }
      ]
    }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('UNKNOWN_INPUT_REFERENCE')
    expect(codes).toContain('UNKNOWN_NODE_REFERENCE')
  })

  it('rejects references to undeclared outputs and forward nodes', () => {
    const invalid = {
      ...validRecipe,
      steps: [
        {
          type: 'step',
          id: 'consumer',
          agentRef: 'research.scout',
          inputs: { value: '$node.producer.result' },
          inputTypes: { value: 'string' }
        },
        {
          type: 'step',
          id: 'producer',
          agentRef: 'research.scout',
          outputs: { result: { type: 'string' } }
        }
      ]
    }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('FORWARD_NODE_REFERENCE')
    const missingOutput = {
      ...validRecipe,
      steps: [
        {
          type: 'step',
          id: 'producer',
          agentRef: 'research.scout',
          outputs: { other: { type: 'string' } }
        },
        {
          type: 'step',
          id: 'consumer',
          agentRef: 'research.scout',
          inputs: { value: '$node.producer.result' }
        }
      ]
    }
    expect(validateRecipe(missingOutput).map((issue) => issue.code)).toContain(
      'UNKNOWN_NODE_OUTPUT_REFERENCE'
    )
  })

  it('stops node traversal at the configured node budget', () => {
    const steps = Array.from({ length: RECIPE_LIMITS.maxNodes + 500 }, (_, index) => ({
      type: 'step',
      id: `node-${index}`,
      agentRef: 'research.scout'
    }))
    const issues = validateRecipe({ ...validRecipe, outputs: undefined, steps })
    expect(issues.filter((issue) => issue.code === 'NODE_LIMIT_EXCEEDED')).toHaveLength(1)
  })

  it('stops nested value traversal at the configured value budget', () => {
    const values = Array.from({ length: RECIPE_LIMITS.maxValueNodes + 500 }, (_, index) => index)
    const recipe = {
      ...validRecipe,
      outputs: undefined,
      steps: [{ type: 'step', id: 'reader', agentRef: 'research.scout', inputs: { values } }]
    }
    const issues = validateRecipe(recipe)
    expect(issues.filter((issue) => issue.code === 'VALUE_NODE_LIMIT_EXCEEDED')).toHaveLength(1)
  })

  it('rejects cyclic node trees and cyclic nested values', () => {
    const cyclicNode: Record<string, unknown> = { type: 'sequence', id: 'cycle', steps: [] }
    ;(cyclicNode.steps as unknown[]).push(cyclicNode)
    const invalidTree = { ...validRecipe, outputs: undefined, steps: [cyclicNode] }
    expect(validateRecipe(invalidTree).map((issue) => issue.code)).toContain(
      'REUSED_OR_CYCLIC_NODE'
    )

    const cyclicInputs: Record<string, unknown> = {}
    cyclicInputs.self = cyclicInputs
    const invalidValues = {
      ...validRecipe,
      outputs: undefined,
      steps: [{ type: 'step', id: 'reader', agentRef: 'research.scout', inputs: cyclicInputs }]
    }
    expect(validateRecipe(invalidValues).map((issue) => issue.code)).toContain(
      'CYCLIC_RECIPE_VALUE'
    )
  })

  it('requires recipe outputs to bind to a declared producer output', () => {
    const invalid = {
      ...validRecipe,
      outputs: { summary: { type: 'string', from: '$node.inspect.missing' } }
    }
    expect(validateRecipe(invalid).map((issue) => issue.code)).toContain(
      'UNKNOWN_NODE_OUTPUT_REFERENCE'
    )
  })

  it('rejects incompatible reference and literal types', () => {
    const invalid = {
      ...validRecipe,
      steps: [
        validRecipe.steps[0],
        {
          type: 'step',
          id: 'consumer',
          agentRef: 'research.scout',
          inputs: { count: '$node.inspect.summary', title: 42 },
          inputTypes: { count: 'number', title: 'string' }
        }
      ]
    }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('REFERENCE_TYPE_MISMATCH')
    expect(codes).toContain('INPUT_LITERAL_TYPE_MISMATCH')
  })

  it('rejects references crossing parallel branch boundaries', () => {
    const invalid = {
      ...validRecipe,
      steps: [
        {
          type: 'parallel',
          id: 'fanout',
          joinPolicy: 'all',
          branches: [
            [
              {
                type: 'step',
                id: 'left',
                agentRef: 'research.scout',
                outputs: { result: { type: 'string' } }
              }
            ],
            [
              {
                type: 'step',
                id: 'right',
                agentRef: 'research.scout',
                inputs: { value: '$node.left.result' }
              }
            ]
          ].map((steps, index) => ({ type: 'sequence', id: `branch-${index}`, steps }))
        }
      ]
    }
    expect(validateRecipe(invalid).map((issue) => issue.code)).toContain('PARALLEL_SCOPE_REFERENCE')
  })

  it('rejects unsupported parallel join policies', () => {
    const invalid = {
      ...validRecipe,
      outputs: undefined,
      steps: [
        {
          type: 'parallel',
          id: 'fanout',
          joinPolicy: 'any',
          branches: [
            { type: 'step', id: 'left', agentRef: 'research.scout' },
            { type: 'step', id: 'right', agentRef: 'research.scout' }
          ]
        }
      ]
    }
    expect(validateRecipe(invalid).map((issue) => issue.code)).toContain('INVALID_JOIN_POLICY')
  })

  it('enforces bounded repeat and scope', () => {
    const invalid = {
      ...validRecipe,
      steps: [
        {
          type: 'repeat',
          id: 'loop',
          maxIterations: 999,
          onMaxIterations: 'continue',
          stopCondition: {},
          steps: [
            {
              type: 'step',
              id: 'work',
              agentRef: 'engineering.implementer',
              outputs: { result: { type: 'string' } }
            }
          ]
        },
        {
          type: 'step',
          id: 'after-loop',
          agentRef: 'research.scout',
          inputs: { value: '$node.work.result' }
        }
      ]
    }
    const codes = validateRecipe(invalid).map((issue) => issue.code)
    expect(codes).toContain('INVALID_REPEAT_BUDGET')
    expect(codes).toContain('INVALID_REPEAT_POLICY')
    expect(codes).toContain('MISSING_STOP_CONDITION')
    expect(codes).toContain('REPEAT_SCOPE_REFERENCE')
  })

  it('allows repeat stop conditions to inspect outputs from their own iteration', () => {
    const recipe = {
      ...validRecipe,
      outputs: undefined,
      steps: [
        {
          type: 'repeat',
          id: 'review-loop',
          maxIterations: 2,
          onMaxIterations: 'pause',
          stopCondition: { accepted: '$node.review.result' },
          steps: [
            {
              type: 'step',
              id: 'review',
              agentRef: 'engineering.reviewer',
              outputs: { result: { type: 'boolean' } }
            }
          ]
        }
      ]
    }
    expect(validateRecipe(recipe)).toEqual([])
  })

  it('parses YAML and rejects malformed or duplicate-key documents', () => {
    const yaml = [
      'schemaVersion: 1',
      'id: yaml-sample',
      'name: YAML Sample',
      'description: YAML fixture',
      'steps:',
      '  - type: step',
      '    id: inspect',
      '    agentRef: research.scout'
    ].join('\n')
    expect(parseRecipeYaml(yaml).id).toBe('yaml-sample')
    expect(() => parseRecipeYaml('schemaVersion: [')).toThrow()
    expect(() => parseRecipeYaml('schemaVersion: 1\nschemaVersion: 1')).toThrow()
  })

  it('validates both pilot YAML manifests against the published JSON Schema', () => {
    const schema = JSON.parse(
      readFileSync(new URL('./recipe-v1.schema.json', import.meta.url), 'utf8')
    )
    const ajv = new Ajv2020({ allErrors: true })
    const validate = ajv.compile(schema)
    const unsupportedJoinPolicy = {
      ...validRecipe,
      steps: [
        {
          type: 'parallel',
          id: 'fanout',
          joinPolicy: 'any',
          branches: [
            { type: 'step', id: 'left', agentRef: 'research.scout' },
            { type: 'step', id: 'right', agentRef: 'research.scout' }
          ]
        }
      ]
    }
    expect(validate(unsupportedJoinPolicy)).toBe(false)

    const manifests = [
      './recipes/development.quick-fix.yaml',
      './recipes/research.investigation.yaml'
    ]
    for (const manifest of manifests) {
      const recipe = parseRecipeYaml(readFileSync(new URL(manifest, import.meta.url), 'utf8'))
      expect(validate(recipe), ajv.errorsText(validate.errors)).toBe(true)
    }
  })

  it('hashes canonically and pins catalog entries', () => {
    const hash = recipeContentHash(validRecipe)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    const reordered = Object.fromEntries(
      Object.entries(validRecipe).toReversed()
    ) as unknown as RecipeDefinition
    expect(recipeContentHash(reordered)).toBe(hash)
    const withoutOutputs: RecipeDefinition = { ...validRecipe }
    delete withoutOutputs.outputs
    const withUndefined = { ...withoutOutputs, outputs: undefined } as unknown as RecipeDefinition
    expect(recipeContentHash(withUndefined)).toBe(recipeContentHash(withoutOutputs))
    const catalog = createRecipeCatalog([
      { recipe: validRecipe, contentHash: hash, source: 'bundled' }
    ])
    expect(catalog.get('sample-recipe')?.contentHash).toBe(hash)
    expect(Object.isFrozen(catalog.get('sample-recipe')?.recipe.steps)).toBe(true)
    expect(Object.isFrozen(validRecipe.steps)).toBe(false)
    expect(() =>
      catalog.register({ recipe: validRecipe, contentHash: hash, source: 'project' })
    ).toThrow('Duplicate recipe id')
    expect(() =>
      createRecipeCatalog([{ recipe: validRecipe, contentHash: 'bad', source: 'bundled' }])
    ).toThrow('hash mismatch')
  })
})
