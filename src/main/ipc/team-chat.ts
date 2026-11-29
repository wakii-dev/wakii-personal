// HOI-59 SF-1 — teamChat:* IPC for the builtin backend (SF-2 chat core consumes these).
// Handlers write the same plugin storage slots panel.html polls, so the
// renderer can move to IPC without waiting for the plugin retirement (SF-5).
import { BrowserWindow, ipcMain } from 'electron'
import { getPluginsDataDir } from '../plugins/discovery/plugin-discovery'
import { PluginKvStore } from '../plugins/storage/plugin-storage-store'
import {
  getBuiltinAutonomySettings,
  setBuiltinAutonomySettings
} from '../team-chat/builtin-autonomy-settings'
import { aggregateWorkerProfile } from '../team-chat/lib/worker-profile.mjs'
import { TEAM_CHAT_LEGACY_STORAGE_ID } from '../team-chat/team-chat-protocol'
import { isTeamChatBuiltinEnabled } from '../team-chat/team-chat-worker-host'
import { withTeamDbVal, listTicketsHistory } from '../team-chat/lib/team-db.mjs'
import { registerTeamChatLinearCatalog } from './register-team-chat-linear-catalog'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'
import type { BotController } from '../bots/bot-controller'

type TeamChatHandlersOptions = {
  userDataPath: string
  /** Bots controller cho seeding ghế room-group (undefined = seeding no-op). */
  getBots?: () => Pick<BotController, 'enabled' | 'list'> | undefined
}

/** Unwrap the plugin host's storage envelope — impl ở team-chat-utils.ts (max-lines 300). */
import { unwrapStoredValue } from './team-chat-utils'
import { registerTeamChatParityHandlers } from './team-chat-parity-handlers'
// Feature B SF-3 — 6 IPC seat (Member Card SOUL/MEMORY) qua seat-memory-host.
import { registerTeamChatSeatHandlers } from './team-chat-seat-handlers'
import { registerTeamChatRoomCreateHandlers } from './team-chat-room-create'
// Item 6 — room live (ghế + vấn đề mở + events) đọc team-chat.db main-side.
import { registerTeamChatLiveHandlers } from './team-chat-live-handlers'
import { isSeatMemoryClaimed } from '../team-chat/seat-memory-tick-section'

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
  // Parity settings handlers (getAppSettings/setAppSettings/captainCmd) — tách file
  // team-chat-parity-handlers.ts (max-lines 300), cùng storage seam.
  registerTeamChatParityHandlers(storage)
  // Feature B SF-3 — seat IPC: app claim room ghi (captain row live), app thứ 2 read-only.
  registerTeamChatSeatHandlers({ claimed: isSeatMemoryClaimed })
  // 'Tạo room team-chat' từ context menu worktree — INSERT rooms app DB, không qua plugin.
  registerTeamChatRoomCreateHandlers(options.getBots)
  // Item 6 — room live snapshot (ghế + vấn đề + events) cho strip đầu room.
  registerTeamChatLiveHandlers()

  ipcMain.removeHandler('teamChat:status')
  ipcMain.removeHandler('teamChat:send')
  ipcMain.removeHandler('teamChat:pollNow')
  ipcMain.removeHandler('teamChat:getTail')
  ipcMain.removeHandler('teamChat:getRooms')
  ipcMain.removeHandler('teamChat:getProjects')
  ipcMain.removeHandler('teamChat:roomCmd')
  ipcMain.removeHandler('teamChat:getRoomStatus')
  ipcMain.removeHandler('teamChat:getWorkerProfile')
  ipcMain.removeHandler('teamChat:pageReq')
  ipcMain.removeHandler('teamChat:getPageRes')
  ipcMain.removeHandler('teamChat:searchReq')
  ipcMain.removeHandler('teamChat:getSearchRes')
  ipcMain.removeHandler('teamChat:getAutonomySettings')
  ipcMain.removeHandler('teamChat:setAutonomySettings')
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
  // SF-2 — room create/close commands (plugin parity: panel.html:1814 writes this slot;
  // the plugin host consumes it while the shim is two-way until SF-5).
  // Parity settings (CEO 18/11): thêm update (meta) + open + delete — đúng bộ action
  // plugin panel.html sendRoomCmd/saveRoomMeta dùng.
  ipcMain.handle(
    'teamChat:roomCmd',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as
        | { action?: unknown; room?: unknown; repo?: unknown; meta?: unknown }
        | undefined
      const ROOM_ACTIONS = ['create', 'close', 'open', 'delete', 'update'] as const
      if (
        !args ||
        !(ROOM_ACTIONS as readonly string[]).includes(String(args.action)) ||
        typeof args.room !== 'string' ||
        !args.room.trim()
      ) {
        return {
          ok: false,
          reason: 'action create|close|open|delete|update and room are required'
        }
      }
      const result = storage().set('team.chat.roomCmd', {
        at: Date.now(),
        action: args.action,
        room: args.room,
        ...(typeof args.repo === 'string' && args.repo ? { repo: args.repo } : {}),
        ...(args.action === 'update' && args.meta && typeof args.meta === 'object'
          ? { meta: args.meta }
          : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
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
  // SF-2 — room status (captain adopt/release, mission state; plugin header parity).
  ipcMain.handle('teamChat:getRoomStatus', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { room?: unknown } | undefined
    const room = typeof args?.room === 'string' ? args.room : ''
    if (!room) {
      return null
    }
    const all = unwrapStoredValue(storage().get('team.chat.roomStatus'))
    if (!all || typeof all !== 'object' || Array.isArray(all)) {
      return null
    }
    return (all as Record<string, unknown>)[room] ?? null
  })
  // HOI-69 — worker profile: aggregate 4 số liệu hiệu suất từ team-chat.db.
  ipcMain.handle('teamChat:getWorkerProfile', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { room?: unknown; name?: unknown } | undefined
    const room = typeof args?.room === 'string' ? args.room : ''
    const name = typeof args?.name === 'string' ? args.name : ''
    if (!room || !name) {
      return null
    }
    return withTeamDbVal((db) => aggregateWorkerProfile(db, room, name), null)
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
    if (!res || typeof res !== 'object') {
      return null
    }
    const entry = res as { req?: unknown; lines?: unknown }
    if (typeof entry.req !== 'string' || (args?.sig ? entry.req !== args.sig : false)) {
      return null
    }
    return entry
  })
  ipcMain.handle(
    'teamChat:searchReq',
    (_event, rawArgs?: unknown): { ok: boolean; reason?: string } => {
      const args = rawArgs as
        | {
            sig?: unknown
            channel?: unknown
            query?: unknown
            sender?: unknown
            kind?: unknown
            since?: unknown
            until?: unknown
          }
        | undefined
      if (!args || typeof args.sig !== 'string' || !args.sig) {
        return { ok: false, reason: 'sig is required' }
      }
      const result = storage().set('team.chat.searchReq', {
        sig: args.sig,
        channel: typeof args.channel === 'string' ? args.channel : 'general',
        query: typeof args.query === 'string' ? args.query : '',
        // HOI-64 — filter tùy chọn (field không có = mọi giá trị, backward).
        ...(typeof args.sender === 'string' && args.sender ? { sender: args.sender } : {}),
        ...(typeof args.kind === 'string' && args.kind ? { kind: args.kind } : {}),
        ...(Number.isFinite(Number(args.since)) && Number(args.since) > 0
          ? { since: Number(args.since) }
          : {}),
        ...(Number.isFinite(Number(args.until)) && Number(args.until) > 0
          ? { until: Number(args.until) }
          : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  ipcMain.handle('teamChat:getSearchRes', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { sig?: unknown } | undefined
    const res = unwrapStoredValue(storage().get('team.chat.searchRes'))
    if (!res || typeof res !== 'object') {
      return null
    }
    const entry = res as { sig?: unknown }
    if (typeof entry.sig !== 'string' || (args?.sig ? entry.sig !== args.sig : false)) {
      return null
    }
    return entry
  })
  // SF-4 — autonomy settings store (kv team-chat.db, key teamChat.builtin.autonomy.<room>);
  // renderer tab autonomy đọc qua đây thay vì kẹt loading khi invoke thiếu handler.
  ipcMain.handle(
    'teamChat:getAutonomySettings',
    (_event, rawArgs?: unknown): { ok: boolean; settings?: unknown; reason?: string } => {
      const args = rawArgs as { room?: unknown } | undefined
      if (!args || typeof args.room !== 'string' || !args.room) {
        return { ok: false, reason: 'room is required' }
      }
      return { ok: true, settings: getBuiltinAutonomySettings(args.room) }
    }
  )
  ipcMain.handle(
    'teamChat:setAutonomySettings',
    (_event, rawArgs?: unknown): { ok: boolean; settings?: unknown; reason?: string } => {
      const args = rawArgs as { room?: unknown; patch?: unknown } | undefined
      if (!args || typeof args.room !== 'string' || !args.room) {
        return { ok: false, reason: 'room is required' }
      }
      if (!args.patch || typeof args.patch !== 'object' || Array.isArray(args.patch)) {
        return { ok: false, reason: 'patch is required' }
      }
      try {
        return {
          ok: true,
          settings: setBuiltinAutonomySettings(args.room, args.patch as Record<string, unknown>)
        }
      } catch (e) {
        return { ok: false, reason: (e as Error)?.message ?? 'setAutonomySettings failed' }
      }
    }
  )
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
  // Autonomy dropdown catalog (plugin parity: roomStatus.catalog) — tách module
  // riêng (lint max-lines 300): register-team-chat-linear-catalog.ts.
  registerTeamChatLinearCatalog()
}

export function broadcastTeamChatTailChanged(getWindows?: () => BrowserWindow[]): void {
  const windows = getWindows?.() ?? BrowserWindow.getAllWindows()
  for (const window of windows) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send('teamChat:tail')
    }
  }
}
