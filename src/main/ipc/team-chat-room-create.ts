// 'Tạo room team-chat' từ context menu worktree (yêu cầu Wakii) — INSERT thẳng
// rooms table app DB, KHÔNG qua plugin invokeCommand (plugin disabled). Đúng
// y logic kit bin đang dùng: ensureRoom INSERT OR IGNORE + meta JSON. Panel
// team-chat thấy room ở tick kế (team-chat-worker-tick publish team.chat.rooms).
import { ipcMain } from 'electron'
import { ensureRoom, withTeamDbVal } from '../team-chat/lib/team-db.mjs'
// Quy tắc room id dùng chung với worktree.create RPC — single source of truth.
export { roomIdForWorktree } from '../team-chat/lib/worktree-room'
import { roomIdForWorktree } from '../team-chat/lib/worktree-room'
import { getBotSeatBotId, setBotSeat } from '../team-chat/bot-seat-map'
import { listRosterMembers } from '../team-chat/company-roster'
import type { BotController } from '../bots/bot-controller'

type RoomRow = { id: string; worktree: string }

/** room id từ tên group — cùng quy tắc slug, lowercase khớp pattern room id
 *  RPC (bots.seat.* giới hạn ^[a-z0-9-]+$). */
export function roomIdForGroup(groupName: string): string {
  return roomIdForWorktree(groupName).toLowerCase()
}

export type CreateRoomResult = { ok: true; room: string; existed: boolean } | { ok: false }

export type CreateRoomArgs = {
  worktree?: unknown
  linearIssue?: unknown
  groupId?: unknown
  groupName?: unknown
}

/** Seeding ghế bot cho room gắn group: MỖI member roster có groupId=X được 1
 *  ghế, map sang bot đã có (roster-import-<botId> trước, tên lower-case sau).
 *  KHÔNG tạo bot mới — member chưa có bot thì bỏ qua. seatId = slug tên member
 *  (pattern ^[a-z0-9-]+$ của kv key — bot-seat-map.ts). Trả danh sách ghế đã gán. */
export function seedGroupRoomSeats(
  room: string,
  groupId: string,
  bots: Pick<BotController, 'enabled' | 'list'>
): string[] {
  if (!bots.enabled()) {
    return []
  }
  const list = bots.list()
  const botsById = new Map(list.map((bot) => [bot.id, bot]))
  const botsByName = new Map(list.map((bot) => [bot.name.trim().toLowerCase(), bot]))
  const seeded: string[] = []
  for (const member of listRosterMembers()) {
    if (member.groupId !== groupId) {
      continue
    }
    const importBotId = /^roster-import-(.+)$/.exec(member.id)?.[1]
    const bot =
      (importBotId ? botsById.get(importBotId) : undefined) ??
      botsByName.get(member.name.trim().toLowerCase())
    if (!bot) {
      continue
    }
    const seatId = roomIdForGroup(member.name)
    if (!seatId || seatId === 'room') {
      continue
    }
    setBotSeat(room, seatId, bot.id)
    seeded.push(seatId)
  }
  return seeded
}

/** (tk_bb6e84ea7f / GH #234) Seed ghế captain mặc định cho room worktree/plain
 *  — room mới KHÔNG được trống (staffing rule): autonomy thấy room không ghế
 *  bot sẽ rơi spawn worker pane thay vì giao bot. Chọn bot enabled đầu làm đại
 *  diện dự án; room đã có ghế captain (harness staffing-on-create) → no-op;
 *  bots disabled → skip. Idempotent qua getBotSeatBotId check. */
export function seedDefaultRoomSeats(
  room: string,
  bots: Pick<BotController, 'enabled' | 'list'>
): string | null {
  if (!bots.enabled()) {
    return null
  }
  if (getBotSeatBotId(room, 'captain') !== null) {
    return null // đã có ghế captain (harness staffing / seed trước) — không nhân
  }
  const bot = bots.list()[0] // bot đầu tiên = đại diện dự án (roster thứ tự)
  setBotSeat(room, 'captain', bot.id)
  return bot.id
}

export function handleTeamChatCreateRoom(
  rawArgs?: unknown,
  getBots?: () => Pick<BotController, 'enabled' | 'list'> | undefined
): CreateRoomResult {
  const args = rawArgs as CreateRoomArgs | undefined
  if (!args) {
    return { ok: false }
  }
  const groupId =
    typeof args.groupId === 'string' && args.groupId.trim() ? args.groupId.trim() : null
  const groupName = typeof args.groupName === 'string' ? args.groupName : ''
  // Nhánh group: room không có worktree (meta.groupId nhận biết) — row vẫn INSERT
  // để FK messages ON (CEO 10/11: không room floating); getRoomWorktree đọc ''
  // → null, caller skip như room chưa bind.
  if (groupId) {
    const room = roomIdForGroup(groupName || groupId)
    const existing = withTeamDbVal(
      (db) => db.prepare('SELECT id FROM rooms WHERE id = ?').get(room),
      undefined
    )
    if (existing !== undefined) {
      return { ok: true, room, existed: true }
    }
    withTeamDbVal((db) => {
      db.prepare(
        'INSERT OR IGNORE INTO rooms (id, worktree, status, meta, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(room, '', 'open', JSON.stringify({ groupId, groupName }), Date.now())
      return true
    }, false)
    if (getBots) {
      seedGroupRoomSeats(room, groupId, getBots() ?? { enabled: () => false, list: () => [] })
    }
    return { ok: true, room, existed: false }
  }
  if (typeof args.worktree !== 'string' || !args.worktree.trim()) {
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
  // (tk_bb6e84ea7f / GH #234) room mới không trống — seed ghế captain mặc định
  if (getBots) {
    seedDefaultRoomSeats(room, getBots() ?? { enabled: () => false, list: () => [] })
  }
  return { ok: true, room, existed: false }
}

/** Rooms gắn group (meta.groupId khớp) — pre-check menu "Create Team Room". */
export function handleTeamChatListRoomsByGroup(rawArgs?: unknown): {
  ok: boolean
  rooms?: RoomRow[]
} {
  const args = rawArgs as { groupId?: unknown } | undefined
  if (!args || typeof args.groupId !== 'string' || !args.groupId.trim()) {
    return { ok: true, rooms: [] }
  }
  const rows = withTeamDbVal(
    (db) =>
      db.prepare('SELECT id, worktree, meta FROM rooms ORDER BY id').all() as (RoomRow & {
        meta: string | null
      })[],
    []
  )
  const rooms: RoomRow[] = []
  for (const row of rows) {
    try {
      const meta = row.meta ? (JSON.parse(row.meta) as { groupId?: unknown }) : null
      if (meta?.groupId === args.groupId) {
        rooms.push({ id: row.id, worktree: row.worktree })
      }
    } catch {
      // meta hỏng — bỏ qua row
    }
  }
  return { ok: true, rooms }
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

export function registerTeamChatRoomCreateHandlers(
  getBots?: () => Pick<BotController, 'enabled' | 'list'> | undefined
): void {
  ipcMain.removeHandler('teamChat:createRoom')
  ipcMain.handle('teamChat:createRoom', (_event, rawArgs?: unknown) =>
    handleTeamChatCreateRoom(rawArgs, getBots)
  )
  ipcMain.removeHandler('teamChat:listRoomsByWorktree')
  ipcMain.handle('teamChat:listRoomsByWorktree', (_event, rawArgs?: unknown) =>
    handleTeamChatListRoomsByWorktree(rawArgs)
  )
  ipcMain.removeHandler('teamChat:listRoomsByGroup')
  ipcMain.handle('teamChat:listRoomsByGroup', (_event, rawArgs?: unknown) =>
    handleTeamChatListRoomsByGroup(rawArgs)
  )
}
