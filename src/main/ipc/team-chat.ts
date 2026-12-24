// HOI-59 SF-1 — teamChat:* IPC for the builtin backend (SF-2 chat core consumes these).
// Handlers write the same plugin storage slots panel.html polls, so the
// renderer can move to IPC without waiting for the plugin retirement (SF-5).
import { BrowserWindow, ipcMain } from 'electron'
import { getPluginsDataDir } from '../plugins/discovery/plugin-discovery'
import { PluginKvStore } from '../plugins/storage/plugin-storage-store'
import { TEAM_CHAT_LEGACY_STORAGE_ID } from '../team-chat/team-chat-protocol'
import { isTeamChatBuiltinEnabled } from '../team-chat/team-chat-worker-host'
import { withTeamDbVal, listTicketsHistory } from '../team-chat/lib/team-db.mjs'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'
import type { BotController } from '../bots/bot-controller'

type TeamChatHandlersOptions = {
  userDataPath: string
  /** Bots controller cho seeding ghế room-group (undefined = seeding no-op). */
  getBots?: () => Pick<BotController, 'enabled' | 'list'> | undefined
}

/** Unwrap the plugin host's storage envelope — impl ở team-chat-utils.ts (max-lines 300). */
import { unwrapStoredValue } from './team-chat-utils'
import { registerTeamChatRoomCreateHandlers } from './team-chat-room-create'
// Item 6 — room live (ghế + vấn đề mở + events) đọc team-chat.db main-side.
import { registerTeamChatLiveHandlers } from './team-chat-live-handlers'
// Task 6 spec 2026-12-24 — gate card: status đọc gates db + resolve qua portal session.
import { registerTeamChatGateBridge } from '../team-chat/team-chat-gate-bridge'

function parseTailLines(raw: unknown): Record<string, unknown>[] {
  const lines = Array.isArray(raw) ? raw : []
  const messages: Record<string, unknown>[] = []
  for (const line of lines) {
    if (typeof line !== 'string') {
      continue
    }
    try {
      const parsed = JSON.parse(line)
      if (parsed && typeof parsed === 'object') {
        messages.push(parsed as Record<string, unknown>)
      }
    } catch {
      // skip broken line
    }
  }
  return messages
}

export function registerTeamChatHandlers(options: TeamChatHandlersOptions): void {
  const storage = () =>
    new PluginKvStore(
      getPluginsDataDir(options.userDataPath),
      TEAM_CHAT_LEGACY_STORAGE_ID,
      'storage.json'
    )
  // 'Tạo room team-chat' từ context menu worktree — INSERT rooms app DB, không qua plugin.
  registerTeamChatRoomCreateHandlers(options.getBots)
  // Item 6 — room live snapshot (ghế + vấn đề + events) cho strip đầu room.
  registerTeamChatLiveHandlers()
  // Task 6 — gate card: duyệt [PLAN] inline qua portal (mutation duy nhất của panel).
  registerTeamChatGateBridge()

  ipcMain.removeHandler('teamChat:status')
  ipcMain.removeHandler('teamChat:send')
  ipcMain.removeHandler('teamChat:pollNow')
  ipcMain.removeHandler('teamChat:getTail')
  ipcMain.removeHandler('teamChat:getRooms')
  ipcMain.removeHandler('teamChat:getProjects')
  ipcMain.removeHandler('teamChat:pageReq')
  ipcMain.removeHandler('teamChat:getPageRes')
  ipcMain.handle('teamChat:getTail', (): Record<string, unknown>[] => {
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
  ipcMain.handle('teamChat:status', (): { builtinEnabled: boolean } => {
    return { builtinEnabled: isTeamChatBuiltinEnabled() }
  })
  ipcMain.handle('teamChat:send', (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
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
  })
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
  // SF-2b — older-page (plugin parity slot; worker consumes req, answers res).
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
    if (!res || typeof res !== 'object') {
      return null
    }
    const entry = res as { req?: unknown; lines?: unknown }
    if (typeof entry.req !== 'string' || (args?.sig ? entry.req !== args.sig : false)) {
      return null
    }
    return entry
  })
  // #8 — TicketsView + provider dropdown (plugin parity: panel.html đọc slot
  // team.chat.providers + bảng tickets trong team-chat.db).
  ipcMain.removeHandler('teamChat:getTickets')
  ipcMain.removeHandler('teamChat:getProviders')
  ipcMain.handle(
    'teamChat:getTickets',
    (_event, rawArgs?: unknown): { ok: boolean; tickets?: unknown; reason?: string } => {
      const args = rawArgs as { room?: unknown } | undefined
      if (!args || typeof args.room !== 'string' || !args.room) {
        return { ok: false, reason: 'room is required' }
      }
      try {
        return {
          ok: true,
          tickets: withTeamDbVal((db) => listTicketsHistory(db, args.room as string), [])
        }
      } catch (e) {
        return { ok: false, reason: (e as Error)?.message ?? 'getTickets failed' }
      }
    }
  )
  ipcMain.handle('teamChat:getProviders', (): { ok: boolean; providers: unknown } => {
    const stored = unwrapStoredValue(storage().get('team.chat.providers'))
    return {
      ok: true,
      providers: stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
    }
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
