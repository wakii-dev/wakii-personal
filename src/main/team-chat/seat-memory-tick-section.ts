// Feature B SF-4 — tick hook seat memory: mỗi 7 phút (design mục 2.2 nhịp poll
// queue) nhặt kv queue + mark tidy của mọi ghế có home trong homes/. Chỉ app
// claim room chạy (biên mục 4); app thứ 2 không claim → no-op im. LLM seam
// không rẻ → tidy dùng fallback prune-oldest trong host.tidyNow (design 2.3).
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { seatHomesRoot } from './seat-home'
import { createSeatMemoryHost, seatMemoryTidyKey } from './seat-memory-host'
import { getTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export const SEAT_MEMORY_TICK_MS = 7 * 60 * 1000

export type SeatMemoryTickState = { lastSeatMemoryAt: number }

/** Claim gate production (pattern captain row live — guardPaneRoomFlip/registry):
 *  team-chat.db có row captain chưa ended = app này claim room. */
export function isSeatMemoryClaimed(): boolean {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare("SELECT COUNT(*) AS n FROM workers WHERE name = 'captain' AND ended_at IS NULL")
      .get() as { n?: unknown } | undefined
    return Number(row?.n ?? 0) > 0
  }, false)
}

export function createSeatMemoryTickSection(options: { claimed: () => boolean }): {
  maybeTick: (state: SeatMemoryTickState, log: (message: string) => void) => Promise<void>
} {
  const host = createSeatMemoryHost({ claimed: options.claimed })
  return {
    maybeTick: async (state, log): Promise<void> => {
      if (!options.claimed()) {
        return
      }
      if (state.lastSeatMemoryAt && Date.now() - state.lastSeatMemoryAt < SEAT_MEMORY_TICK_MS) {
        return
      }
      state.lastSeatMemoryAt = Date.now()
      let seats: string[] = []
      try {
        seats = readdirSync(seatHomesRoot(), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
      } catch {
        return // chưa có homes/ — không có ghế nào
      }
      for (const seatId of seats) {
        await host.processQueue(seatId).catch((error: unknown) => {
          log(`[seat-memory] queue ${seatId} lỗi: ${(error as Error)?.message || String(error)}`)
        })
        // HOI-84: tidy mang chiều room — mark legacy cấp ghế + mark từng room
        // có MEMORY.md trong home ghế (mark key tidy.<seat>.<room>).
        if (withTeamDbVal((db: TeamDb) => getTeamKv(db, seatMemoryTidyKey(seatId)), null) === '1') {
          await host.tidyNow(seatId).catch((error: unknown) => {
            log(`[seat-memory] tidy ${seatId} lỗi: ${(error as Error)?.message || String(error)}`)
          })
        }
        let rooms: string[] = []
        try {
          rooms = readdirSync(join(seatHomesRoot(), seatId), { withFileTypes: true })
            .filter(
              (entry) =>
                entry.isDirectory() &&
                existsSync(join(seatHomesRoot(), seatId, entry.name, 'MEMORY.md'))
            )
            .map((entry) => entry.name)
        } catch {
          // home ghế không quét được → bỏ qua room của ghế này
        }
        for (const room of rooms) {
          if (
            withTeamDbVal((db: TeamDb) => getTeamKv(db, seatMemoryTidyKey(seatId, room)), null) ===
            '1'
          ) {
            await host.tidyNow(seatId, room).catch((error: unknown) => {
              log(
                `[seat-memory] tidy ${seatId}/${room} lỗi: ${(error as Error)?.message || String(error)}`
              )
            })
          }
        }
      }
    }
  }
}

/** Instance production — tick builtin chạy qua runTeamChatTick. */
export const seatMemoryTick = createSeatMemoryTickSection({ claimed: isSeatMemoryClaimed })
