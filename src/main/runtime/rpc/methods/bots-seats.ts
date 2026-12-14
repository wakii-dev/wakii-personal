import { defineMethod, InvalidArgumentError } from '../core'
import { BotSeatAssign, BotSeatList } from '../../../../shared/rpc-contract/bots-params-connector'
import { getBotSeatBotId, listAllBotSeats, setBotSeat } from '../../../team-chat/bot-seat-map'

// SLICE D (nợ 4) — CLI/RPC cho ghế bot team-chat. Ghế là con trỏ kv vào bot
// Bots (src/main/team-chat/bot-seat-map.ts); primitives A của lane seat-heal.
// Schemas ở shared/rpc-contract/bots-params.ts để catalog shared giữ được —
// room/seatId giới hạn ^[a-z0-9-]+$ vì kv key nối chuỗi (dot/khoảng trắng
// trong seatId sẽ đè key lân cận).

export const BOT_SEAT_METHODS = [
  defineMethod({
    name: 'bots.seat.list',
    permission: 'workspace',
    share: 'not-shared',
    params: BotSeatList,
    handler: ({ room }, { runtime }) => {
      const names = new Map(runtime.bots.list().map((bot) => [bot.id, bot.name]))
      const seats = listAllBotSeats()
        .filter((seat) => room === undefined || seat.room === room)
        .map((seat) => ({ ...seat, botName: names.get(seat.botId) }))
      return { seats }
    }
  }),
  defineMethod({
    name: 'bots.seat.assign',
    permission: 'workspace',
    share: 'not-shared',
    params: BotSeatAssign,
    handler: ({ room, seatId, botId }, { runtime }) => {
      const key = botId.toLowerCase()
      const bot = runtime.bots
        .list()
        .find((entry) => entry.id === botId || entry.name.toLowerCase() === key)
      if (!bot) {
        throw new InvalidArgumentError(`No bot named ${botId}`)
      }
      setBotSeat(room, seatId, bot.id)
      // setBotSeat đi qua withTeamDbVal có thể nuốt lỗi write — verify đọc lại.
      if (getBotSeatBotId(room, seatId) !== bot.id) {
        throw new Error(`seat write failed: ${room}/${seatId}`)
      }
      return { room, seatId, botId: bot.id }
    }
  })
]
