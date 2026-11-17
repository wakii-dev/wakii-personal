// HOI-59 SF-1 — teamChat:* IPC for the builtin backend (SF-2 chat core consumes these).
// Handlers write the same plugin storage slots panel.html polls, so the
// renderer can move to IPC without waiting for the plugin retirement (SF-5).
import { BrowserWindow, ipcMain } from 'electron'
import { getPluginsDataDir } from '../plugins/plugin-discovery'
import { PluginKvStore } from '../plugins/plugin-storage-store'
import { TEAM_CHAT_PLUGIN_ID } from '../team-chat/team-chat-protocol'
import {
  getBuiltinAutonomySettings,
  setBuiltinAutonomySettings
} from '../team-chat/builtin-autonomy-settings'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'

type TeamChatHandlersOptions = {
  userDataPath: string
}

/** Unwrap the plugin host's storage envelope: `{value: data}` or `{value: {value: data}}` (tick parity). */
function unwrapStoredValue(stored: unknown): unknown {
  const outer = stored as { value?: { value?: unknown } | unknown } | null
  if (!outer || typeof outer !== 'object' || Array.isArray(outer)) {
    return stored
  }
  const inner = outer.value
  if (inner && typeof inner === 'object' && 'value' in (inner as Record<string, unknown>)) {
    return (inner as { value?: unknown }).value
  }
  return inner
}

function parseTailLines(raw: unknown): Array<Record<string, unknown>> {
  const lines = Array.isArray(raw) ? raw : []
  const messages: Array<Record<string, unknown>> = []
  for (const line of lines) {
    if (typeof line !== 'string') continue
    try {
      const parsed = JSON.parse(line)
      if (parsed && typeof parsed === 'object') messages.push(parsed as Record<string, unknown>)
    } catch {
      // skip broken line
    }
  }
  return messages
}

export function registerTeamChatHandlers(options: TeamChatHandlersOptions): void {
  const storage = () =>
    new PluginKvStore(getPluginsDataDir(options.userDataPath), TEAM_CHAT_PLUGIN_ID, 'storage.json')

  ipcMain.removeHandler('teamChat:status')
  ipcMain.removeHandler('teamChat:send')
  ipcMain.removeHandler('teamChat:pollNow')
  ipcMain.removeHandler('teamChat:getTail')
  ipcMain.removeHandler('teamChat:getRooms')
  ipcMain.removeHandler('teamChat:getProjects')
  ipcMain.removeHandler('teamChat:roomCmd')
  ipcMain.removeHandler('teamChat:getRoomStatus')
  ipcMain.removeHandler('teamChat:pageReq')
  ipcMain.removeHandler('teamChat:getPageRes')
  ipcMain.removeHandler('teamChat:searchReq')
  ipcMain.removeHandler('teamChat:getSearchRes')
  ipcMain.removeHandler('teamChat:getAutonomySettings')
  ipcMain.removeHandler('teamChat:setAutonomySettings')
  ipcMain.removeHandler('teamChat:getProviders')
  ipcMain.removeHandler('teamChat:getTickets')
  ipcMain.handle('teamChat:getTail', (): Array<Record<string, unknown>> => {
    return parseTailLines(unwrapStoredValue(storage().get('team.chat.tail')))
  })
  ipcMain.handle('teamChat:getRooms', (): unknown => {
    const rooms = unwrapStoredValue(storage().get('team.chat.rooms'))
    return Array.isArray(rooms) ? rooms : []
  })
  // SF-2 — focused-worktree snapshot the worker publishes (projects-focus.mjs):
  // renderer auto-follow reads currentPath from here (plugin parity: panel.html poll slot).
  ipcMain.handle('teamChat:getProjects', (): unknown => {
    return unwrapStoredValue(storage().get('team.chat.projects'))
  })
  // SF-2 — room create/close commands (plugin parity: panel.html:1814 writes this slot;
  // the plugin host consumes it while the shim is two-way until SF-5).
  ipcMain.handle(
    'teamChat:roomCmd',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as { action?: unknown; room?: unknown; repo?: unknown } | undefined
      if (
        !args ||
        (args.action !== 'create' && args.action !== 'close') ||
        typeof args.room !== 'string' ||
        !args.room.trim()
      ) {
        return { ok: false, reason: 'action create|close and room are required' }
      }
      const result = storage().set('team.chat.roomCmd', {
        at: Date.now(),
        action: args.action,
        room: args.room,
        ...(typeof args.repo === 'string' && args.repo ? { repo: args.repo } : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  ipcMain.handle('teamChat:status', (): { builtinEnabled: boolean } => {
    return { builtinEnabled: process.env.ORCA_TEAM_CHAT_BUILTIN === '1' }
  })
  ipcMain.handle(
    'teamChat:send',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as { text?: unknown; channel?: unknown } | undefined
      if (!args || typeof args.text !== 'string' || !args.text.trim()) {
        return { ok: false, reason: 'text is required' }
      }
      const result = storage().set('team.chat.send', {
        at: Date.now(),
        from: 'owner',
        role: 'owner',
        text: args.text,
        ...(typeof args.channel === 'string' ? { channel: args.channel } : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  ipcMain.handle(
    'teamChat:pollNow',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      // Room-scoped poll (autonomy tick cần biết room); shape thiếu room vẫn hợp lệ.
      const args = rawArgs as { room?: unknown } | undefined
      const room = typeof args?.room === 'string' && args.room ? args.room : undefined
      const result = storage().set('team.chat.autonomy.pollNow', {
        at: Date.now(),
        ...(room ? { room } : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  // SF-2 — room status (captain adopt/release, mission state; plugin header parity).
  ipcMain.handle('teamChat:getRoomStatus', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { room?: unknown } | undefined
    const room = typeof args?.room === 'string' ? args.room : ''
    if (!room) return null
    const all = unwrapStoredValue(storage().get('team.chat.roomStatus'))
    if (!all || typeof all !== 'object' || Array.isArray(all)) return null
    return (all as Record<string, unknown>)[room] ?? null
  })
  // SF-2b — older-page + room search (plugin parity slots; worker consumes req, answers res).
  ipcMain.handle(
    'teamChat:pageReq',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as { sig?: unknown; channel?: unknown; before?: unknown } | undefined
      if (!args || typeof args.sig !== 'string' || !args.sig) {
        return { ok: false, reason: 'sig is required' }
      }
      const result = storage().set('team.chat.pageReq', {
        sig: args.sig,
        channel: typeof args.channel === 'string' ? args.channel : 'general',
        before: typeof args.before === 'number' ? args.before : 0
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  ipcMain.handle('teamChat:getPageRes', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { sig?: unknown } | undefined
    const res = unwrapStoredValue(storage().get('team.chat.pageRes'))
    if (!res || typeof res !== 'object') return null
    const entry = res as { req?: unknown; lines?: unknown }
    if (typeof entry.req !== 'string' || (args?.sig ? entry.req !== args.sig : false)) return null
    return entry
  })
  ipcMain.handle(
    'teamChat:searchReq',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as { sig?: unknown; channel?: unknown; query?: unknown } | undefined
      if (!args || typeof args.sig !== 'string' || !args.sig) {
        return { ok: false, reason: 'sig is required' }
      }
      const result = storage().set('team.chat.searchReq', {
        sig: args.sig,
        channel: typeof args.channel === 'string' ? args.channel : 'general',
        query: typeof args.query === 'string' ? args.query : ''
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  ipcMain.handle('teamChat:getSearchRes', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { sig?: unknown } | undefined
    const res = unwrapStoredValue(storage().get('team.chat.searchRes'))
    if (!res || typeof res !== 'object') return null
    const entry = res as { sig?: unknown }
    if (typeof entry.sig !== 'string' || (args?.sig ? entry.sig !== args.sig : false)) return null
    return entry
  })
  // SF-2 REDO — settings drawer + autonomy panel IPC (spec: "nếu thiếu — pattern SF-1").
  // Settings sống trong team-chat.db kv (teamChat.builtin.autonomy.<room>), KHÔNG
  // đụng key plugin team.chat.autonomy.<room> (spec SF-4).
  ipcMain.handle(
    'teamChat:getAutonomySettings',
    (_event, rawArgs?: unknown): unknown => {
      const args = rawArgs as { room?: unknown } | undefined
      if (!args || typeof args.room !== 'string' || !args.room) {
        return { ok: false, reason: 'room is required' }
      }
      return { ok: true, settings: getBuiltinAutonomySettings(args.room) }
    }
  )
  ipcMain.handle(
    'teamChat:setAutonomySettings',
    (_event, rawArgs?: unknown): unknown => {
      const args = rawArgs as { room?: unknown; patch?: unknown } | undefined
      if (!args || typeof args.room !== 'string' || !args.room) {
        return { ok: false, reason: 'room is required' }
      }
      if (!args.patch || typeof args.patch !== 'object' || Array.isArray(args.patch)) {
        return { ok: false, reason: 'patch object is required' }
      }
      try {
        return {
          ok: true,
          settings: setBuiltinAutonomySettings(args.room, args.patch as Record<string, unknown>)
        }
      } catch (error) {
        return { ok: false, reason: error instanceof Error ? error.message : 'save failed' }
      }
    }
  )
  // Providers panel đọc slot team.chat.providers worker publish (plugin parity:
  // panel.html:615 storage.get team.chat.providers).
  ipcMain.handle('teamChat:getProviders', (): unknown => {
    const providers = unwrapStoredValue(storage().get('team.chat.providers'))
    return {
      ok: true,
      providers:
        providers && typeof providers === 'object' && !Array.isArray(providers) ? providers : {}
    }
  })
  // Tickets read-only: state autonomy (tickets) nằm với plugin đến SF-3 — builtin
  // derive từ roomStatus[room].autonomy.tickets khi có, mặc định rỗng (không bịa).
  ipcMain.handle('teamChat:getTickets', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { room?: unknown } | undefined
    if (!args || typeof args.room !== 'string' || !args.room) {
      return { ok: false, reason: 'room is required' }
    }
    const all = unwrapStoredValue(storage().get('team.chat.roomStatus'))
    const roomEntry =
      all && typeof all === 'object' && !Array.isArray(all)
        ? (all as Record<string, unknown>)[args.room]
        : null
    const autonomy =
      roomEntry && typeof roomEntry === 'object'
        ? (roomEntry as { autonomy?: unknown }).autonomy
        : null
    const tickets =
      autonomy && typeof autonomy === 'object'
        ? (autonomy as { tickets?: unknown }).tickets
        : null
    return { ok: true, tickets: Array.isArray(tickets) ? tickets : [] }
  })
}

export function broadcastTeamChatTailChanged(getWindows?: () => BrowserWindow[]): void {
  const windows = getWindows?.() ?? BrowserWindow.getAllWindows()
  for (const window of windows) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send('teamChat:tail')
    }
  }
}
