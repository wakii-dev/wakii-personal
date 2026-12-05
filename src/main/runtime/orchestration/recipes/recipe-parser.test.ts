// P1-1 tests — schema nghiêm trên 4 recipe thật + reject các vi phạm cap/field.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  parseRecipeYaml,
  RecipeParseError,
  RECIPE_MAX_ITERATIONS
} from './recipe-parser'

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// Bun-runner cwd có thể không phải repo root — thử các gốc ứng viên, chọn chỗ có recipes.
const REPO_ROOT_CANDIDATES = [
  process.cwd(),
  '/Users/hoivu/Desktop/projects/orca',
  resolve(process.cwd(), '..'),
  resolve(process.cwd(), '../..')
]
const repoRoot =
  REPO_ROOT_CANDIDATES.find((dir) => existsSync(resolve(dir, 'rules/team-ops/recipes'))) ??
  process.cwd()

const recipePath = (name: string) => resolve(repoRoot, 'rules/team-ops/recipes', name)

const realRecipes = ['fix-pipeline', 'feature-pipeline', 'investigate', 'qa-sweep']

describe('parseRecipeYaml — 4 recipe thật (AC6 xanh)', () => {
  it.each(realRecipes)('validate %s pass', (name) => {
    const graph = parseRecipeYaml(readFileSync(recipePath(`${name}.workflow.yaml`), 'utf8'))
    expect(graph.name).toBe(name)
    expect(graph.nodes.length).toBeGreaterThan(0)
    expect(graph.totalSteps).toBeLessThanOrEqual(40)
  })
})

describe('schema nghiêm — deny unknown field (AC6 đỏ trên cũ)', () => {
  it('reject field lạ ở cấp gốc kèm tên lỗi', () => {
    expect(() =>
      parseRecipeYaml('name: x\ndescription: y\nsteps:\n  - id: a\n    type: step\n    agent: smith\n    description: d\nsecretBackdoor: merge-always')
    ).toThrow(RecipeParseError)
  })

  it('reject maxIterations vượt cap 5', () => {
    const bad =
      'name: x\ndescription: y\nsteps:\n  - id: loop\n    type: repeat\n    maxIterations: 99\n    onMaxIterations: escalate-blocked\n    steps:\n      - id: a\n        type: step\n        agent: smith\n        description: d'
    expect(() => parseRecipeYaml(bad)).toThrow(RecipeParseError)
    expect(() => parseRecipeYaml(bad)).toThrow(/maxIterations/)
  })
})
