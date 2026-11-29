// Item 6 — room live IPC: snapshot ghế + vấn đề mở + events của 1 room, đọc
// team-chat.db main-side qua connection chính (không spawn CLI — impact gate a;
// filter theo room ở main, renderer không thấy room khác — gate b).
import { ipcMain } from 'electron'
import { withTeamDbVal } from '../team-chat/lib/team-db.mjs'
import { roomLiveSnapshot } from '../team-chat/lib/team-room-live.mjs'

const EMPTY_SNAPSHOT = { seats: [], problems: [], events: [] }

export function registerTeamChatLiveHandlers(): void {
  ipcMain.removeHandler('teamChat:getRoomLive')
  ipcMain.handle('teamChat:getRoomLive', (_event, rawArgs?: unknown): unknown => {
    const args = rawArgs as { room?: unknown; sinceEventId?: unknown } | undefined
    const room = typeof args?.room === 'string' ? args.room : ''
    if (!room) {
      return { ok: false, reason: 'room is required' }
    }
    const sinceEventId = Number.isFinite(Number(args?.sinceEventId))
      ? Number(args?.sinceEventId)
      : 0
    try {
      const snapshot = withTeamDbVal((db) => roomLiveSnapshot(db, room, { sinceEventId }), null)
      return { ok: true, ...(snapshot ?? EMPTY_SNAPSHOT) }
    } catch (e) {
      return { ok: false, reason: (e as Error)?.message ?? 'getRoomLive failed' }
    }
  })
}
