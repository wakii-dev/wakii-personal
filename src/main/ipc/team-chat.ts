// HOI-59 SF-1 — teamChat:* IPC for the builtin backend (SF-2 chat core consumes these).
// Handlers write the same plugin storage slots panel.html polls, so the
// renderer can move to IPC without waiting for the plugin retirement (SF-5).
import { BrowserWindow, ipcMain } from 'electron'
import { getPluginsDataDir } from '../plugins/plugin-discovery'
import { PluginKvStore } from '../plugins/plugin-storage-store'
import { TEAM_CHAT_PLUGIN_ID } from '../team-chat/team-chat-protocol'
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
}

export function broadcastTeamChatTailChanged(getWindows?: () => BrowserWindow[]): void {
  const windows = getWindows?.() ?? BrowserWindow.getAllWindows()
  for (const window of windows) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send('teamChat:tail')
    }
  }
}
