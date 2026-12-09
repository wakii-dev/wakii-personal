import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  createBundledRecipeCatalog,
  getBundledRecipeCatalog,
  registerBundledManifests
} from './bundled-recipe-catalog'
import { bundledRecipeManifests } from './bundled-recipe-manifests.generated'
import { recipeContentHash } from './recipe-contract'
import { createRecipeCatalog } from './recipe-catalog'

const RECIPES_DIR = join(import.meta.dirname, 'recipes')

function manifestStemsOnDisk(): string[] {
  return readdirSync(RECIPES_DIR)
    .filter((name) => name.endsWith('.yaml'))
    .map((name) => name.slice(0, -'.yaml'.length))
    .sort()
}

describe('bundledRecipeManifests (lockstep với recipes/*.yaml)', () => {
  it('map sinh ra khớp đúng mọi YAML trên đĩa — key theo file stem, value nguyên byte', () => {
    const stems = manifestStemsOnDisk()
    expect(stems.length).toBeGreaterThanOrEqual(2)
    expect(Object.keys(bundledRecipeManifests).sort()).toEqual(stems)
    for (const stem of stems) {
      expect(bundledRecipeManifests[stem]).toBe(
        readFileSync(join(RECIPES_DIR, `${stem}.yaml`), 'utf8')
      )
    }
  })
})

describe('createBundledRecipeCatalog', () => {
  it('đăng ký đủ mọi manifest, source bundled, hash khớp canonical, list sort theo id', () => {
    const catalog = createBundledRecipeCatalog()
    const entries = catalog.list()
    expect(entries.map((entry) => entry.recipe.id)).toEqual(
      entries.map((entry) => entry.recipe.id).sort()
    )
    expect(entries.length).toBe(manifestStemsOnDisk().length)
    for (const entry of entries) {
      expect(entry.source).toBe('bundled')
      expect(entry.contentHash).toBe(recipeContentHash(entry.recipe))
      expect(catalog.get(entry.recipe.id)?.recipe).toBeDefined()
    }
    expect(catalog.validateAll()).toEqual([])
  })

  it('mỗi lần gọi dựng catalog độc lập — không rò state giữa process', () => {
    const first = createBundledRecipeCatalog()
    const second = createBundledRecipeCatalog()
    expect(second.list().length).toBe(first.list().length)
  })

  it('getBundledRecipeCatalog là singleton trong process', () => {
    expect(getBundledRecipeCatalog()).toBe(getBundledRecipeCatalog())
    expect(getBundledRecipeCatalog().list().length).toBeGreaterThan(0)
  })

  it('1 manifest hỏng → fail-loud với tên nguồn, catalog không nhận entry đó', () => {
    const catalog = createRecipeCatalog()
    const broken = 'schemaVersion: 2\nid: broken\nname: Broken\ndescription: nope\nsteps: []\n'
    expect(() => registerBundledManifests(catalog, { broken })).toThrow(/Bundled recipe "broken"/)
    expect(catalog.list()).toEqual([])
  })
})
