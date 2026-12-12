import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadProjectRecipes } from './project-recipe-catalog'

const VALID_YAML = `schemaVersion: 1
id: project-echo
name: Project Echo
description: Recipe do project tự mang.
inputs:
  question:
    type: string
    required: true
steps:
  - type: step
    id: answer
    agentRef: research.scout
    prompt: Trả lời câu hỏi.
    inputs:
      question: '$input.question'
    inputTypes:
      question: string
    outputs:
      findings:
        type: artifact_ref
        required: true
outputs:
  report:
    type: artifact_ref
    from: '$node.answer.findings'
    required: true
`

describe('loadProjectRecipes', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'project-recipes-'))
  })
  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('thư mục vắng → catalog rỗng, không lỗi', () => {
    const catalog = loadProjectRecipes(root)
    expect(catalog).toEqual({ recipes: [], issues: [] })
  })

  it('đọc YAML hợp lệ: recipe + contentHash + nguồn', () => {
    mkdirSync(join(root, '.wakii', 'recipes'), { recursive: true })
    writeFileSync(join(root, '.wakii', 'recipes', 'echo.yaml'), VALID_YAML)
    const catalog = loadProjectRecipes(root)
    expect(catalog.issues).toEqual([])
    expect(catalog.recipes).toHaveLength(1)
    expect(catalog.recipes[0]?.recipe.id).toBe('project-echo')
    expect(catalog.recipes[0]?.contentHash).toMatch(/^[0-9a-f]{64}$/)
    expect(catalog.recipes[0]?.source).toContain('echo.yaml')
  })

  it('YAML sai hợp đồng → issue mang tên file + lỗi validate, recipe không vào', () => {
    mkdirSync(join(root, '.wakii', 'recipes'), { recursive: true })
    writeFileSync(
      join(root, '.wakii', 'recipes', 'bad.yaml'),
      'schemaVersion: 1\nid: bad\nname: Bad\nsteps: []\n'
    )
    const catalog = loadProjectRecipes(root)
    expect(catalog.recipes).toEqual([])
    expect(catalog.issues).toHaveLength(1)
    expect(catalog.issues[0]?.file).toContain('bad.yaml')
    expect(catalog.issues[0]?.problems.length).toBeGreaterThan(0)
  })

  it('chỉ nhận *.yaml/*.yml, bỏ file khác', () => {
    mkdirSync(join(root, '.wakii', 'recipes'), { recursive: true })
    writeFileSync(join(root, '.wakii', 'recipes', 'echo.yaml'), VALID_YAML)
    writeFileSync(join(root, '.wakii', 'recipes', 'notes.txt'), 'not a recipe')
    writeFileSync(join(root, '.wakii', 'recipes', 'README.md'), '# docs')
    const catalog = loadProjectRecipes(root)
    expect(catalog.recipes).toHaveLength(1)
    expect(catalog.issues).toEqual([])
  })
})
