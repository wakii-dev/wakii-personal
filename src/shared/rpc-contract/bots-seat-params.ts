import * as z from 'zod'
import { requiredString } from './rpc-param-primitives'

// Bot seats in team-chat rooms (SLICE D): room/seatId become a string-concatenated
// kv key — a dot or space in either would overwrite a neighbouring key.
export const BOT_SEAT_KEY_PART_PATTERN = /^[a-z0-9-]+$/

export const BotSeatList = z.object({
  room: z.string().regex(BOT_SEAT_KEY_PART_PATTERN).optional()
})

export const BotSeatAssign = z.object({
  room: z.string().regex(BOT_SEAT_KEY_PART_PATTERN),
  seatId: z.string().regex(BOT_SEAT_KEY_PART_PATTERN),
  botId: requiredString('Missing bot id')
})
