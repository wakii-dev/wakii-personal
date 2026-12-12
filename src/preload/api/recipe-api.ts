// Phase B P1 — preload API recipe: preview read-only per-recipe, run mutation
// (engine-side fence/permission), status per-run + push ping broadcast. Renderer
// không poll: nghe ping rồi fetch per-run (zero-leak — mẫu getRoomStatus).
import { ipcRenderer } from 'electron'
import type {
  RecipePreviewResult,
  RecipeRunResult,
  RecipeRunStatusResult
} from '../../shared/recipes/recipe-wire'

export type RecipeApi = {
  /** Read-only: cây plan-preview của 1 recipe (R2) — trước khi có bất kỳ dispatch. */
  preview: (args: { recipeId: string }) => Promise<RecipePreviewResult>
  /** Mutation owner action — engine-side fence/permission (B-2), renderer không tự chạy. */
  run: (args: {
    recipeId: string
    confirmed: true
    inputs?: Record<string, unknown>
  }) => Promise<RecipeRunResult>
  /** Read-only per-run: trạng thái từng step (R3) — không trả toàn bộ runs. */
  status: (args: { runId: string }) => Promise<RecipeRunStatusResult>
  /** Ping broadcast khi run đổi trạng thái; renderer fetch per-run sau ping. */
  onStatusChanged: (callback: () => void) => () => void
}

export const recipeApi: RecipeApi = {
  preview: (args) => ipcRenderer.invoke('recipe:preview', args),
  run: (args) => ipcRenderer.invoke('recipe:run', args),
  status: (args) => ipcRenderer.invoke('recipe:status', args),
  onStatusChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on('recipe:status', listener)
    return () => ipcRenderer.removeListener('recipe:status', listener)
  }
}
