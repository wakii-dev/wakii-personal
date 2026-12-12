import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseRecipeYaml, recipeContentHash, type RecipeDefinition } from './recipe-contract'

// R2.1 — recipe scope project: `.wakii/recipes/*.{yaml,yml}` trong worktree.
// Cùng hợp đồng Recipe v1 như bundle; project đứng SAU bundle khi trùng id
// (bundle là chuẩn phiên bản app, project là biến thể của chính team).

export type ProjectRecipeEntry = {
  recipe: RecipeDefinition
  contentHash: string
  /** Đường dẫn file nguồn, hiển thị lỗi/dẫn chứng. */
  source: string
}

export type ProjectRecipeIssue = {
  file: string
  problems: string
}

export type ProjectRecipeCatalog = {
  recipes: ProjectRecipeEntry[]
  issues: ProjectRecipeIssue[]
}

const RECIPE_EXTENSIONS = ['.yaml', '.yml']

function isRecipeFile(name: string): boolean {
  return RECIPE_EXTENSIONS.some((ext) => name.endsWith(ext))
}

/** Đọc mọi recipe project của `root`; thư mục vắng = catalog rỗng, không lỗi. */
export function loadProjectRecipes(root: string): ProjectRecipeCatalog {
  const dir = join(root, '.wakii', 'recipes')
  let names: string[]
  try {
    names = readdirSync(dir).filter(isRecipeFile).sort()
  } catch {
    return { recipes: [], issues: [] }
  }
  const recipes: ProjectRecipeEntry[] = []
  const issues: ProjectRecipeIssue[] = []
  for (const name of names) {
    const source = join(dir, name)
    try {
      const recipe = parseRecipeYaml(readFileSync(source, 'utf8'))
      recipes.push({ recipe, contentHash: recipeContentHash(recipe), source })
    } catch (error) {
      issues.push({
        file: source,
        problems: error instanceof Error ? error.message : String(error)
      })
    }
  }
  return { recipes, issues }
}
