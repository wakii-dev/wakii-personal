// Seat-heal SLICE C (task_600c33e3815e) — reconcile-on-write ghế bot: catalog
// bots đổi (xoá bot / seed tái tạo trùng tên uid mới) → ghế tự sắp lại theo
// contract task_eb6029dc1736 case 6/7:
//   • seat trỏ uid chết + catalog còn bot CÙNG TÊN → re-point sang uid mới
//   • không có bot cùng tên → gỡ mọi ghế của bot đó + ĐÚNG 1 tin system ⚠️
//     (dedupe theo bot — 2 ghế cùng bot chỉ 1 tin; reconcile lại không tin thừa)
import { insertMessage, withTeamDb } from './lib/team-db.mjs'
import { listAllBotSeats, rePointBotSeat, removeBotSeatsByBot } from './bot-seat-map'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

export type CatalogBot = { id: string; name: string }

/** Ghế trỏ bot không còn trong catalog → tự sắp lại. Gọi từ listener
 *  onBotsWritten (wiring giữ snapshot previous lần gọi trước). */
export function reconcileBotSeats(current: CatalogBot[], opts: { previous: CatalogBot[] }): void {
  const liveIds = new Set(current.map((bot) => bot.id))
  const seats = listAllBotSeats()
  const deadSeats = seats.filter((seat) => !liveIds.has(seat.botId))
  // Dedupe theo bot: 1 bot nhiều ghế/nhiều room chỉ xử lý + báo 1 lần.
  const deadBotIds = [...new Set(deadSeats.map((seat) => seat.botId))]
  for (const deadId of deadBotIds) {
    const oldName = opts.previous.find((bot) => bot.id === deadId)?.name
    const sameName = oldName
      ? current.find((bot) => bot.name === oldName && bot.id !== deadId)
      : undefined
    if (sameName) {
      // Case 7 — seed tái tạo trùng tên: mọi ghế cũ trỏ sang uid mới.
      for (const seat of deadSeats.filter((seat) => seat.botId === deadId)) {
        rePointBotSeat(seat.room, seat.seatId, sameName.id)
      }
      continue
    }
    // Case 6 — bot bị xoá: gỡ ghế ở mọi room + 1 tin ⚠️ per bot (room đầu
    // còn ghế làm nơi post).
    const removed = removeBotSeatsByBot(deadId)
    if (removed > 0) {
      const noticeRoom = deadSeats.find((seat) => seat.botId === deadId)?.room ?? ''
      withTeamDb((db: TeamDb) => {
        insertMessage(db, {
          room: noticeRoom,
          from: 'system',
          role: 'system',
          text: `⚠️ bot "${oldName ?? deadId}" đã bị xoá — gỡ ${removed} ghế bot trong room team-chat`,
          at: Date.now()
        })
      })
    }
  }
}
