import { recipeContentHash, validateRecipe, type RecipeDefinition } from './recipe-contract'

export type RecipeCatalogEntry = {
  recipe: RecipeDefinition
  contentHash: string
  source: 'bundled' | 'project' | 'user'
}
export type RecipeCatalogIssue = { id: string; issues: ReturnType<typeof validateRecipe> }

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child)
    }
  }
  return value
}

export function createRecipeCatalog(entries: RecipeCatalogEntry[] = []) {
  const byId = new Map<string, RecipeCatalogEntry>()

  const register = (entry: RecipeCatalogEntry): void => {
    const issues = validateRecipe(entry.recipe)
    if (issues.length > 0) {
      throw new Error(
        `Invalid recipe "${entry.recipe?.id}": ${issues.map((issue) => issue.code).join(', ')}`
      )
    }
    const actualHash = recipeContentHash(entry.recipe)
    if (entry.contentHash !== actualHash) {
      throw new Error(`Recipe hash mismatch: ${entry.recipe.id}`)
    }
    if (byId.has(entry.recipe.id)) {
      throw new Error(`Duplicate recipe id: ${entry.recipe.id}`)
    }
    const snapshot = JSON.parse(JSON.stringify(entry.recipe)) as RecipeDefinition
    byId.set(entry.recipe.id, Object.freeze({ ...entry, recipe: deepFreeze(snapshot) }))
  }

  for (const entry of entries) {
    register(entry)
  }

  return Object.freeze({
    register,
    get(id: string): RecipeCatalogEntry | undefined {
      return byId.get(id)
    },
    list(): RecipeCatalogEntry[] {
      return [...byId.values()].sort((a, b) => a.recipe.id.localeCompare(b.recipe.id))
    },
    validateAll(): RecipeCatalogIssue[] {
      return [...byId.values()].flatMap((entry) => {
        const issues = validateRecipe(entry.recipe)
        return issues.length ? [{ id: entry.recipe.id, issues }] : []
      })
    }
  })
}
