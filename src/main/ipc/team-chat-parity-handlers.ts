// Parity settings drawer handlers (CEO 18/11) — tách khỏi team-chat.ts (max-lines
// 300): slots name/roster/settings/workers plugin panel.html saveSettings đọc/ghi,
// captainCmd wake/adopt/release (plugin parity panel.html:1915-1929).
import { app, ipcMain } from 'electron'
import type { PluginKvStore } from '../plugins/storage/plugin-storage-store'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'
import { unwrapStoredValue } from './team-chat-utils'
import {
  resolveTeamChatRosterMirrorPath,
  writeTeamChatRosterMirror
} from '../team-chat/team-chat-roster-seed'

export function registerTeamChatParityHandlers(storage: () => PluginKvStore): void {
  // Parity settings drawer (CEO 18/11) — slots name/roster/settings/workers plugin
  // panel.html saveSettings đọc/ghi. Settings whitelist 3 field, concurrency clamp 1-8.
  ipcMain.removeHandler('teamChat:getAppSettings')
  ipcMain.handle('teamChat:getAppSettings', (): { ok: boolean; [k: string]: unknown } => {
    const readSlot = (key: string): unknown => unwrapStoredValue(storage().get(key))
    const name = readSlot('team.chat.name')
    const roster = readSlot('team.chat.roster')
    const settings = readSlot('team.chat.settings')
    const workers = readSlot('team.chat.workers')
    const agents = readSlot('team.chat.agents')
    return {
      ok: true,
      name: typeof name === 'string' ? name : '',
      roster: Array.isArray(roster) ? roster : [],
      settings:
        settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {},
      workers: Array.isArray(workers) ? workers : [],
      agents: agents && typeof agents === 'object' && !Array.isArray(agents) ? agents : {}
    }
  })
  ipcMain.removeHandler('teamChat:setAppSettings')
  ipcMain.handle(
    'teamChat:setAppSettings',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as
        | { name?: unknown; roster?: unknown; settings?: unknown; agents?: unknown }
        | undefined
      if (!args || typeof args !== 'object') {
        return { ok: false, reason: 'patch is required' }
      }
      const writes: { key: string; value: PluginJsonValue }[] = []
      if (typeof args.name === 'string') {
        writes.push({ key: 'team.chat.name', value: args.name })
      }
      if (Array.isArray(args.roster)) {
        writes.push({ key: 'team.chat.roster', value: args.roster as PluginJsonValue })
      }
      if (args.settings && typeof args.settings === 'object' && !Array.isArray(args.settings)) {
        const raw = args.settings as Record<string, unknown>
        const merged: Record<string, unknown> = {}
        const prev = unwrapStoredValue(storage().get('team.chat.settings'))
        if (prev && typeof prev === 'object' && !Array.isArray(prev)) {
          Object.assign(merged, prev)
        }
        if (raw.concurrency !== undefined) {
          const n = Number(raw.concurrency)
          merged.concurrency = Number.isFinite(n) ? Math.min(8, Math.max(1, Math.round(n))) : 3
        }
        if (typeof raw.defaultProvider === 'string') {
          merged.defaultProvider = raw.defaultProvider
        }
        if (typeof raw.autoFollowWorktree === 'boolean') {
          merged.autoFollowWorktree = raw.autoFollowWorktree
        }
        writes.push({ key: 'team.chat.settings', value: merged as PluginJsonValue })
      }
      // Feature Member Card (CEO 19/11) — agents map key nm {provider?, brief?,
      // role?}: merge-upsert vào slot team.chat.agents (KHÔNG xoá key không
      // thuộc roster hiện tại — member có thể tạm ẩn).
      if (args.agents && typeof args.agents === 'object' && !Array.isArray(args.agents)) {
        const merged: Record<string, unknown> = {}
        // prev: envelope chuẩn {value: map} hoặc raw map (store không bọc envelope).
        const prevRaw = storage().get('team.chat.agents')
        const prev = unwrapStoredValue(prevRaw)
        const prevMap =
          prev && typeof prev === 'object' && !Array.isArray(prev)
            ? prev
            : prevRaw &&
                typeof prevRaw === 'object' &&
                !Array.isArray(prevRaw) &&
                !('value' in prevRaw)
              ? prevRaw
              : null
        if (prevMap && typeof prevMap === 'object' && !Array.isArray(prevMap)) {
          Object.assign(merged, prevMap)
        }
        for (const [nm, entry] of Object.entries(args.agents as Record<string, unknown>)) {
          if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
            merged[nm] = entry
          }
        }
        writes.push({ key: 'team.chat.agents', value: merged as PluginJsonValue })
      }
      for (const w of writes) {
        const result = storage().set(w.key, w.value)
        if (!result.ok) {
          return { ok: false, reason: result.error }
        }
      }
      // Mirror contract plugin cũ bỏ lại khi retire: mọi save đụng slot feeding
      // mirror (name/roster/settings) phải ghi lại roster.json ngay — kit bins
      // (team-captain-spawn/team-orch/team-worker-split) và ensureWorkerBots
      // lần chạy sau đọc file này. Best-effort: fail chỉ warn, không fail save.
      const mirrorRelevant =
        typeof args.name === 'string' ||
        Array.isArray(args.roster) ||
        writes.some((w) => w.key === 'team.chat.settings')
      if (mirrorRelevant) {
        try {
          writeTeamChatRosterMirror({
            storage: storage(),
            rosterPath: resolveTeamChatRosterMirrorPath(app.getPath('home'))
          })
        } catch (error) {
          console.warn('[team-chat] roster mirror write failed:', error)
        }
      }
      return { ok: true }
    }
  )
  // Captain wake/adopt/release — slot team.chat.captainCmd (plugin parity panel.html:1915-1929).
  ipcMain.removeHandler('teamChat:captainCmd')
  ipcMain.handle(
    'teamChat:captainCmd',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as { action?: unknown; room?: unknown; pane?: unknown } | undefined
      const CAPTAIN_ACTIONS = ['wake', 'adopt', 'release'] as const
      if (
        !args ||
        !(CAPTAIN_ACTIONS as readonly string[]).includes(String(args.action)) ||
        typeof args.room !== 'string' ||
        !args.room.trim()
      ) {
        return { ok: false, reason: 'action wake|adopt|release and room are required' }
      }
      const result = storage().set('team.chat.captainCmd', {
        at: Date.now(),
        action: args.action,
        room: args.room,
        ...(typeof args.pane === 'string' && args.pane ? { pane: args.pane } : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
}
