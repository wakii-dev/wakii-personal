// 'Tạo room team-chat' từ context menu worktree (yêu cầu Wakii) — INSERT thẳng
// rooms table app DB, KHÔNG qua plugin invokeCommand (plugin disabled). Đúng
// y logic kit bin đang dùng: ensureRoom INSERT OR IGNORE + meta JSON. Panel
// team-chat thấy room ở tick kế (team-chat-worker-tick publish team.chat.rooms).
import { basename } from 'node:path'
import { ipcMain } from 'electron'
import { ensureRoom, withTeamDbVal } from '../team-chat/lib/team-db.mjs'

type RoomRow = { id: string; worktree: string }

/** room id = tên worktree (basename), chỉ giữ [a-z0-9._-] — kv/room id an toàn. */
export function roomIdForWorktree(worktree: string): string {
  const base = basename(worktree.replace(/\\/g, '/')).trim()
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '')
  return (cleaned || 'room').slice(0, 60)
}

export type CreateRoomResult = { ok: true; room: string; existed: boolean } | { ok: false }

export function handleTeamChatCreateRoom(rawArgs?: unknown): CreateRoomResult {
  const args = rawArgs as { worktree?: unknown; linearIssue?: unknown } | undefined
  if (!args || typeof args.worktree !== 'string' || !args.worktree.trim()) {
    return { ok: false }
  }
  const worktree = args.worktree.replace(/\\/g, '/')
  const room = roomIdForWorktree(worktree)
  const existing = withTeamDbVal(
    (db) => db.prepare('SELECT id FROM rooms WHERE id = ?').get(room),
    undefined
  )
  if (existing !== undefined) {
    return { ok: true, room, existed: true }
  }
  withTeamDbVal((db) => {
    ensureRoom(db, room, worktree)
    const linearIssue =
      typeof args?.linearIssue === 'string' && args.linearIssue.trim()
        ? args.linearIssue.trim()
        : null
    if (linearIssue) {
      db.prepare('UPDATE rooms SET meta = ? WHERE id = ?').run(
        JSON.stringify({ linearIssue }),
        room
      )
    }
    return true
  }, false)
  return { ok: true, room, existed: false }
}

export function handleTeamChatListRoomsByWorktree(rawArgs?: unknown): {
  ok: boolean
  rooms?: RoomRow[]
} {
  const args = rawArgs as { worktree?: unknown } | undefined
  if (!args || typeof args.worktree !== 'string' || !args.worktree.trim()) {
    return { ok: true, rooms: [] }
  }
  const worktree = args.worktree.replace(/\\/g, '/')
  const rooms = withTeamDbVal(
    (db) =>
      db
        .prepare('SELECT id, worktree FROM rooms WHERE worktree = ? ORDER BY id')
        .all(worktree) as RoomRow[],
    []
  )
  return { ok: true, rooms }
}

export function registerTeamChatRoomCreateHandlers(): void {
  ipcMain.removeHandler('teamChat:createRoom')
  ipcMain.handle('teamChat:createRoom', (_event, rawArgs?: unknown) =>
    handleTeamChatCreateRoom(rawArgs)
  )
  ipcMain.removeHandler('teamChat:listRoomsByWorktree')
  ipcMain.handle('teamChat:listRoomsByWorktree', (_event, rawArgs?: unknown) =>
    handleTeamChatListRoomsByWorktree(rawArgs)
  )
}
