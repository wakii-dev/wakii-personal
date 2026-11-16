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
import { listActiveTickets, withTeamDbVal } from '../team-chat/lib/team-db.mjs'
import type { PluginJsonValue } from '../../shared/plugins/workers/plugin-host-api'

type TeamChatHandlersOptions = {
  userDataPath: string
}

export function registerTeamChatHandlers(options: TeamChatHandlersOptions): void {
  const storage = () =>
    new PluginKvStore(getPluginsDataDir(options.userDataPath), TEAM_CHAT_PLUGIN_ID, 'storage.json')

  ipcMain.removeHandler('teamChat:status')
  ipcMain.removeHandler('teamChat:send')
  ipcMain.removeHandler('teamChat:pollNow')
  ipcMain.removeHandler('teamChat:getAutonomySettings')
  ipcMain.removeHandler('teamChat:setAutonomySettings')
  ipcMain.removeHandler('teamChat:getTickets')
  ipcMain.removeHandler('teamChat:getProviders')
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
      // HOI-59 SF-4: nhận {room, at} — plugin consumer (main.mjs seam HOI-20)
      // đọc pnVal.room để log; room optional giữ backward-compat caller cũ.
      const args = rawArgs as { room?: unknown } | undefined
      const room =
        typeof args?.room === 'string' && args.room.trim() ? args.room.trim() : undefined
      const result = storage().set('team.chat.autonomy.pollNow', {
        at: Date.now(),
        ...(room ? { room } : {})
      } as PluginJsonValue)
      return result.ok ? { ok: true } : { ok: false, reason: result.error }
    }
  )
  ipcMain.handle(
    'teamChat:getAutonomySettings',
    (_event, rawArgs?: unknown): { ok: boolean; settings?: unknown; reason?: string } => {
      const args = rawArgs as { room?: unknown } | undefined
      const room = typeof args?.room === 'string' ? args.room.trim() : ''
      if (!room) return { ok: false, reason: 'room is required' }
      return { ok: true, settings: getBuiltinAutonomySettings(room) }
    }
  )
  ipcMain.handle(
    'teamChat:setAutonomySettings',
    (_event, rawArgs?: unknown): { ok: boolean; settings?: unknown; reason?: string } => {
      const args = rawArgs as { room?: unknown; patch?: unknown } | undefined
      const room = typeof args?.room === 'string' ? args.room.trim() : ''
      if (!room) return { ok: false, reason: 'room is required' }
      if (!args?.patch || typeof args.patch !== 'object' || Array.isArray(args.patch)) {
        return { ok: false, reason: 'patch object is required' }
      }
      return {
        ok: true,
        settings: setBuiltinAutonomySettings(room, args.patch as Record<string, unknown>)
      }
    }
  )
  ipcMain.handle(
    'teamChat:getTickets',
    (_event, rawArgs?: unknown): { ok: boolean; tickets?: unknown; reason?: string } => {
      const args = rawArgs as { room?: unknown } | undefined
      const room = typeof args?.room === 'string' ? args.room.trim() : ''
      if (!room) return { ok: false, reason: 'room is required' }
      const tickets = withTeamDbVal((db) => listActiveTickets(db, room), [])
      return { ok: true, tickets }
    }
  )
  ipcMain.handle('teamChat:getProviders', (): { ok: boolean; providers: unknown } => {
    // Slot team.chat.providers do plugin publish — đến SF-3 builtin mới có dữ
    // liệu thật; UI đọc slot hiện hữu, rỗng → graceful empty.
    const raw = storage().get('team.chat.providers')
    const providers =
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw
        : { config: {}, availability: {}, roomAgent: {} }
    return { ok: true, providers }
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
