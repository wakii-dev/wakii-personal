import {
  BOT_ITEM_EVENT_KINDS,
  botItemEventId,
  type BotItemEvent
} from '../../shared/bots/bot-items'
import type { BotItemEventRecord } from './bot-items-schema'

export function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/** Null so a failed read can `.catch(warn)` to "unknown". */
export function warn(error: unknown): null {
  console.warn('[bots] items', error)
  return null
}

export function eventView(event: BotItemEventRecord): BotItemEvent {
  return {
    id: botItemEventId(event.id),
    kind: BOT_ITEM_EVENT_KINDS.find((kind) => kind === event.kind) ?? 'edited',
    actor: event.actor,
    data: event.data,
    at: event.createdAt
  }
}
