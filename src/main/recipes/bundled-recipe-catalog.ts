import { bundledRecipeManifests } from './bundled-recipe-manifests.generated'
import { parseRecipeYaml, recipeContentHash, type RecipeDefinition } from './recipe-contract'
import { createRecipeCatalog } from './recipe-catalog'

type RecipeCatalog = ReturnType<typeof createRecipeCatalog>

/** Đăng ký mọi manifest bundled; parse+validate toàn bộ trước, 1 manifest hỏng thì fail-loud
 *  cả cụm, không đăng nửa vời. */
export function registerBundledManifests(
  catalog: RecipeCatalog,
  manifests: Readonly<Record<string, string>> = bundledRecipeManifests
): void {
  const parsed: RecipeDefinition[] = Object.entries(manifests).map(([sourceName, yaml]) => {
    try {
      return parseRecipeYaml(yaml)
    } catch (error) {
      throw new Error(
        `Bundled recipe "${sourceName}": ${error instanceof Error ? error.message : String(error)}`
      )
    }
  })
  for (const recipe of parsed) {
    catalog.register({ recipe, contentHash: recipeContentHash(recipe), source: 'bundled' })
  }
}

/** Catalog in-process nạp từ bundled YAML — app bootstrap và CLI `orca recipe` dựng riêng mỗi process. */
export function createBundledRecipeCatalog(): RecipeCatalog {
  const catalog = createRecipeCatalog()
  registerBundledManifests(catalog)
  return catalog
}

let appProcessCatalog: RecipeCatalog | undefined

/** Singleton cho process app — bootstrap gọi 1 lần lúc start (design D2), consumer
 *  sau này (renderer/RPC) lấy từ đây; CLI không dùng hàm này (catalog riêng). */
export function getBundledRecipeCatalog(): RecipeCatalog {
  appProcessCatalog ??= createBundledRecipeCatalog()
  return appProcessCatalog
}
