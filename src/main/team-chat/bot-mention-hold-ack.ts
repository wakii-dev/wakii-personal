// CAPTAIN-OFFLINE HOLD + ACK 3 nhịp (task_02c095ac1112) — kv + system-post
// helpers cho bot mention tick section (tách file: oxlint max-lines 300).
// HOLD: tin OWNER khi captain offline KHÔNG gọi bot thay — vào hàng chờ kv per
// room, captain quay lại online thì flush vào room cho captain. Tin worker/bot
// route như cũ (chỉ role owner bị hold).
// ACK: router invoke bot → bot phải ACK trong cửa sổ BOT_ACK_WINDOW_MS; quá
// hạn không thấy tin sender=tên bot sau invokeAt → post system ⚠ kiểm bot.
import { getTeamKv, insertMessage, setTeamKv, withTeamDb, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export const OWNER_QUEUE_KEY_PREFIX = 'team.chat.owner.queue.'
export const BOT_ACK_PENDING_PREFIX = 'team.chat.bot.ackPending.'
export const BOT_ACK_WINDOW_MS = 2 * 60 * 1000

export type OwnerQueueEntry = { at: number; from: string; text: string }

export function readOwnerQueue(room: string): OwnerQueueEntry[] {
  const v = withTeamDbVal(
    (db: TeamDb) => getTeamKv(db, `${OWNER_QUEUE_KEY_PREFIX}${room}`),
    null as unknown
  )
  return Array.isArray(v) ? (v as OwnerQueueEntry[]) : []
}

export function writeOwnerQueue(room: string, queue: OwnerQueueEntry[]): void {
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `${OWNER_QUEUE_KEY_PREFIX}${room}`, queue)
    return true
  }, false)
}

export function postSystem(room: string, text: string): void {
  withTeamDb((db: TeamDb) => {
    insertMessage(db, { room, from: 'system', role: 'system', text, at: Date.now() })
  })
}

export function recordAckPending(room: string, botName: string, at: number): void {
  const key = `${BOT_ACK_PENDING_PREFIX}${room}`
  const cur = withTeamDbVal((db: TeamDb) => getTeamKv(db, key), null as unknown) as Record<
    string,
    number
  > | null
  const map: Record<string, number> = cur && typeof cur === 'object' ? { ...cur } : {}
  map[botName] = at
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, key, map)
    return true
  }, false)
}
