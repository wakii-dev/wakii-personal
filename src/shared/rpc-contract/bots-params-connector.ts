import * as z from 'zod'
import { ACCESS_REQUEST_TOKEN_PATTERN } from '../connector-bot-access-contract'
import { requiredString } from './rpc-param-primitives'

/** Grant or Decline one waiting Request access ask for a bot on this host. */
export const BotAccessDecide = z.object({
  requestId: z.string().min(1).max(128),
  decision: z.enum(['granted', 'declined'])
})

/** The owner's "Review in Orca" link (orca://bot/<botId>/access-request): its single-use token, and the bot it names. */
export const BotAccessRedeem = z.object({
  token: z.string().regex(ACCESS_REQUEST_TOKEN_PATTERN),
  /** Today's links name no bot; a future one may. */
  botId: requiredString('Missing bot id').optional()
})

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
