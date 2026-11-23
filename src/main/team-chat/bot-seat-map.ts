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
      // GH#233 — data cũ ghi raw (không JSON-quote): raw không rỗng dùng làm
      // botId, không chết ghế. Rỗng/khoảng trắng vẫn bỏ qua.
      const raw = String(row.value).trim()
      if (raw) {
        seats.push({ seatId: row.key.slice(seatPrefix(room).length), botId: raw })
      }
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

// Seat-heal SLICE A (task_600c33e3815e) — primitive toàn cục cho reconcile/heal:
// list mọi ghế mọi room, re-point con trỏ, gỡ theo bot.

const GLOBAL_SEAT_PREFIX = `team.chat.botseat.`

/** Mọi ghế bot ở mọi room {room, seatId, botId} — key rác (value không phải
 *  JSON) bỏ qua, không chết list. room parse từ phần sau prefix tới '.' đầu
 *  (room id là slug không chứa '.'); seatId = phần còn lại. */
export function listAllBotSeats(): { room: string; seatId: string; botId: string }[] {
  const rows = withTeamDbVal(
    (db: TeamDb) =>
      db
        .prepare('SELECT key, value FROM kv WHERE key LIKE ? ORDER BY key')
        .all(`${GLOBAL_SEAT_PREFIX}%`) as { key: string; value: unknown }[],
    []
  )
  const seats: { room: string; seatId: string; botId: string }[] = []
  for (const row of rows) {
    const rest = row.key.slice(GLOBAL_SEAT_PREFIX.length)
    const dot = rest.indexOf('.')
    if (dot <= 0 || dot === rest.length - 1) {
      continue // key hỏng — bỏ qua
    }
    try {
      seats.push({
        room: rest.slice(0, dot),
        seatId: rest.slice(dot + 1),
        botId: String(JSON.parse(String(row.value)))
      })
    } catch {
      // kv rác — bỏ qua
    }
  }
  return seats
}

/** Re-point ghế sang bot khác: ghi đè con trỏ kv (INSERT OR REPLACE nên
 *  idempotent — gọi 2 lần vẫn đúng 1 row). */
export function rePointBotSeat(room: string, seatId: string, newBotId: string): void {
  setBotSeat(room, seatId, newBotId)
}

/** Xoá MỌI ghế trỏ bot này ở mọi room, trả số ghế đã xoá. */
export function removeBotSeatsByBot(botId: string): number {
  const seats = listAllBotSeats().filter((seat) => seat.botId === botId)
  let removed = 0
  for (const seat of seats) {
    if (removeBotSeat(seat.room, seat.seatId)) {
      removed++
    }
  }
  return removed
}
