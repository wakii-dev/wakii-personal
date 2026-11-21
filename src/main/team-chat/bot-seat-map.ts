// Feature C SF-1 — ghế bot trong room team-chat là ALIAS: con trỏ kv vào bot
// Bots (design 2026-11-21-design-feature-c.md §1.1). Khác ghế worker (seat-home
// sinh homes/<seat>/SOUL.md), ghế bot KHÔNG sinh home team-chat — SOUL/MEMORY
// 1 nguồn sự thật ở Bots (trade-off §7.8). kv per-room: 1 room N ghế bot.
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export function botSeatKvKey(room: string, seatId: string): string {
  return `team.chat.botseat.${room}.${seatId}`
}

function seatPrefix(room: string): string {
  return `${botSeatKvKey(room, '')}`
}

/** Thêm/ghi đè ghế bot: kv `team.chat.botseat.<room>.<seatId>` = botId. */
export function setBotSeat(room: string, seatId: string, botId: string): void {
  withTeamDbVal((db: TeamDb) => {
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
      botSeatKvKey(room, seatId),
      JSON.stringify(botId),
      Date.now()
    )
    return true
  }, false)
}

/** botId của ghế, hoặc null khi ghế không tồn tại (đã gỡ/chưa thêm). */
export function getBotSeatBotId(room: string, seatId: string): string | null {
  const value = withTeamDbVal(
    (db: TeamDb) =>
      db.prepare('SELECT value FROM kv WHERE key = ?').get(botSeatKvKey(room, seatId)) as
        | { value?: unknown }
        | undefined,
    undefined
  )
  if (value === undefined || value === null) {
    return null
  }
  try {
    return String(JSON.parse(String(value.value)))
  } catch {
    return null
  }
}

/** Ghế bot của 1 room — ghế room khác không lẫn vào (prefix kv per-room). */
export function listBotSeats(room: string): { seatId: string; botId: string }[] {
  const rows = withTeamDbVal(
    (db: TeamDb) =>
      db
        .prepare('SELECT key, value FROM kv WHERE key LIKE ? ORDER BY key')
        .all(`${seatPrefix(room)}%`) as { key: string; value: unknown }[],
    []
  )
  const seats: { seatId: string; botId: string }[] = []
  for (const row of rows) {
    try {
      seats.push({
        seatId: row.key.slice(seatPrefix(room).length),
        botId: String(JSON.parse(String(row.value)))
      })
    } catch {
      // kv rác — bỏ qua, không chết list
    }
  }
  return seats
}

/** Gỡ ghế: xoá kv — bot nguyên vẹn (không có home team-chat để xoá).
 *  Trả false khi ghế không tồn tại (gỡ lần 2). */
export function removeBotSeat(room: string, seatId: string): boolean {
  return (
    withTeamDbVal((db: TeamDb) => {
      const existed =
        db.prepare('SELECT key FROM kv WHERE key = ?').get(botSeatKvKey(room, seatId)) !== undefined
      if (!existed) {
        return false
      }
      db.prepare('DELETE FROM kv WHERE key = ?').run(botSeatKvKey(room, seatId))
      return true
    }, false) === true
  )
}
