// The one public timeline: team-chat.db's ticket events and its autonomy cron's alerts become
// system lines in the bot group room of the same name. The pass runs when the team-chat worker's
// existing tick reports the tail changed — it never polls on its own. Lines persist like any post
// and are idempotent per source row, so a replay writes each once.
import { withTeamDbVal } from '../team-chat/lib/team-db.mjs'
import type { BotGroup } from '../../shared/bots/bot-group'
import type { BotGroupRuntime } from './bot-group-runtime'

// The autonomy cron's failure markers: a 🛑 alert reads as failed, a ⚠️ one as a plain warning.
// Codepoints tường minh + /u (warden P1): 🛑 là surrogate pair, ⚠️ có combining selector —
// regex literal với emoji trần bị oxlint no-misleading-character-class chặn.
const CRON_SENDER = 'autonomy'
const CRON_ALERT = /^(\u{1F6D1}|\u26A0\uFE0F)/u

const EVENT_CURSOR_KEY = 'botgroup.timeline.events'
const MESSAGE_CURSOR_KEY = 'botgroup.timeline.messages'

/** One team-chat source row mirrored into a room. */
export type TeamChatTimelineRow = {
  source: 'event' | 'cron'
  id: number
  room: string
  /** An event's payload JSON; a cron alert's message payload JSON (`{ text }`). */
  payload: string | null
}

/** The room whose name is the team-chat room's, so its timeline lands there. */
export function roomGroupOf(groups: BotGroupRuntime, room: string): BotGroup | null {
  const wanted = room.trim().toLowerCase()
  if (!wanted) {
    return null
  }
  return groups.store.list().find((group) => group.name.trim().toLowerCase() === wanted) ?? null
}

function lifecycleId(row: TeamChatTimelineRow): string {
  return row.source === 'event' ? `ticket-event:${row.id}` : `cron-alert:${row.id}`
}

/** Appends one mirrored line for `row` into its room; null when the room has no group of that
 *  name, the row is no alert, or the line was already written. */
export function mirrorTimelineRow(
  groups: BotGroupRuntime,
  row: TeamChatTimelineRow
): { groupId: string; text: string } | null {
  const group = roomGroupOf(groups, row.room)
  if (!group) {
    return null
  }
  const id = lifecycleId(row)
  if (groups.store.message(id)) {
    return null
  }
  let text: string
  let lifecycle: {
    operationId: string
    stage: 'ticket' | 'cron'
    outcome?: 'failed'
    ticket?: string
    actor?: string
  }
  if (row.source === 'event') {
    const payload = readPayload(row.payload)
    const ticket = asText(payload.ticket) ?? asText(payload.identifier)
    const stage = asText(payload.stage) ?? 'updated'
    const actor = asText(payload.actor)
    text = `⚙ [${ticket ?? row.room}] ticket stage: ${stage}${actor ? ` — by ${actor}` : ''}`
    lifecycle = {
      operationId: id,
      stage: 'ticket',
      ...(ticket ? { ticket } : {}),
      ...(actor ? { actor } : {})
    }
  } else {
    const alert = asText(readPayload(row.payload).text) ?? ''
    if (!CRON_ALERT.test(alert)) {
      return null
    }
    // 🛑 marks the cron's failure alert; ⚠️ stays a plain warning line.
    text = alert
    lifecycle = {
      operationId: id,
      stage: 'cron',
      ...(alert.startsWith('🛑') ? { outcome: 'failed' as const } : {})
    }
  }
  try {
    groups.store.append({
      id,
      groupId: group.id,
      author: { kind: 'system', name: CRON_SENDER },
      text,
      createdAt: Date.now(),
      turns: [],
      lifecycle
    })
    groups.changed(group.id)
    return { groupId: group.id, text }
  } catch (error) {
    // The unique id means a concurrent pass wrote it first; either way it is there once.
    if (!groups.store.message(id)) {
      console.warn('[bot-groups] could not mirror a team-chat timeline row', error)
    }
    return null
  }
}

function readPayload(payload: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(payload ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined

/** Mirrors every team-chat timeline row since the stored cursors, then saves them. The first pass
 *  mirrors nothing but DOES write its cursors (initialized=false) — skipping that write would
 *  deadlock the mirror: every later pass would read the cursors as absent again and mirror nothing,
 *  forever. Later passes save whenever the heads moved past the stored cursors. */
export function applyTimelineTail(
  groups: BotGroupRuntime,
  read: {
    events: number
    messages: number
    initialized: boolean
    rows: TeamChatTimelineRow[]
  },
  saveCursors: (values: [string, number][]) => void
): void {
  for (const row of read.rows) {
    mirrorTimelineRow(groups, row)
  }
  if (!read.initialized || read.rows.length > 0) {
    saveCursors([
      [EVENT_CURSOR_KEY, read.events],
      [MESSAGE_CURSOR_KEY, read.messages]
    ])
  }
}

export function tailTicketTimelineIntoRooms(groups: BotGroupRuntime): void {
  const read = withTeamDbVal(readTimelineTail, null)
  if (!read) {
    return
  }
  applyTimelineTail(groups, read, (values) => {
    withTeamDbVal((db: TeamDbHandle) => {
      for (const [key, value] of values) {
        db.prepare(
          'INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
        ).run(key, String(value), Date.now())
      }
    }, null)
  })
}

type TeamDbHandle = {
  prepare: (sql: string) => {
    get: (...args: unknown[]) => Record<string, unknown> | undefined
    all: (...args: unknown[]) => Record<string, unknown>[]
    run: (...args: unknown[]) => unknown
  }
}

function readTimelineTail(db: TeamDbHandle): {
  events: number
  messages: number
  /** False on the first pass: the cursors were absent, so they must be written even with no rows. */
  initialized: boolean
  rows: TeamChatTimelineRow[]
} {
  const cursorOf = (key: string): number | null => {
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key)
    return row ? Number(row.value) : null
  }
  const eventCursor = cursorOf(EVENT_CURSOR_KEY)
  const messageCursor = cursorOf(MESSAGE_CURSOR_KEY)
  const eventHead = Number(
    db.prepare("SELECT max(id) AS head FROM events WHERE kind = 'ticket.timeline'").get()?.head ?? 0
  )
  const messageHead = Number(
    db.prepare("SELECT max(rowid) AS head FROM messages WHERE sender = 'autonomy'").get()?.head ?? 0
  )
  // A missing cursor is a first pass: start at the heads, mirroring nothing.
  if (eventCursor === null || messageCursor === null) {
    return { events: eventHead, messages: messageHead, initialized: false, rows: [] }
  }
  const events = db
    .prepare(
      "SELECT id, room, payload FROM events WHERE kind = 'ticket.timeline' AND id > ? ORDER BY id"
    )
    .all(eventCursor)
  const messages = db
    .prepare(
      "SELECT rowid AS id, room, payload FROM messages WHERE sender = 'autonomy' AND rowid > ? ORDER BY rowid"
    )
    .all(messageCursor)
  return {
    events: eventHead,
    messages: messageHead,
    initialized: true,
    rows: [
      ...events.map((row) => ({
        source: 'event' as const,
        id: Number(row.id),
        room: String(row.room ?? ''),
        payload: (row.payload as string | null) ?? null
      })),
      ...messages.map((row) => ({
        source: 'cron' as const,
        id: Number(row.id),
        room: String(row.room ?? ''),
        payload: (row.payload as string | null) ?? null
      }))
    ]
  }
}
