// FIX-2 fix-223 lint cleanup — tách handler getLinearCatalog khỏi team-chat.ts
// (max-lines 300, lint-staged soi cả file). Logic giữ nguyên: fetch on-demand
// qua task-source linear CLI, cache 30' tránh đập Linear rate-limit.
import { ipcMain } from 'electron'
import {
  catalogStatesAsNames,
  createLinearSource,
  normalizeCatalog
} from '../team-chat/lib/task-source/linear.mjs'

const LINEAR_CATALOG_TTL_MS = 30 * 60 * 1000
let linearCatalogCache: { at: number; data: unknown } | null = null

export function registerTeamChatLinearCatalog(): void {
  ipcMain.removeHandler('teamChat:getLinearCatalog')
  ipcMain.handle(
    'teamChat:getLinearCatalog',
    async (): Promise<{ ok: boolean; catalog?: unknown; reason?: string }> => {
      const now = Date.now()
      if (linearCatalogCache && now - linearCatalogCache.at < LINEAR_CATALOG_TTL_MS) {
        return { ok: true, catalog: linearCatalogCache.data }
      }
      try {
        const source = createLinearSource()
        const projects = await source.listProjects()
        const teamKey = projects.find((p) => p.teamKeys.length > 0)?.teamKeys[0] ?? ''
        const rawStates = teamKey ? await source.listStates(teamKey) : []
        // catalogStatesAsNames: stateIds lưu NAME khớp filterLinearIssues (match state.name).
        const catalog = normalizeCatalog(projects, catalogStatesAsNames(rawStates), now)
        linearCatalogCache = { at: now, data: catalog }
        return { ok: true, catalog }
      } catch (e) {
        return { ok: false, reason: (e as Error)?.message ?? 'getLinearCatalog failed' }
      }
    }
  )
}
