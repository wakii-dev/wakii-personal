import type { MessageRow, MessageType } from '../orchestration-records'
import { exposeMessageListTimestamps } from '../utc-timestamp'
import type { OrchestrationDb } from '../orchestration-db'

/** Tách khỏi message-inbox.ts (warden P1 attempt 2 — lint max-lines ≤300); logic giữ nguyên. */
export function getInbox(
  this: OrchestrationDb,
  limit = 20,
  runId?: string,
  room?: string
): MessageRow[] {
  // Room filter main-side (item 7): NULL-room legacy rows stay visible to every room.
  const runSql = runId !== undefined ? ' WHERE run_id = ?' : ' WHERE 1=1'
  const roomSql = room ? ' AND (room IS NULL OR room = ?)' : ''
  const list = room
    ? this.db
        .prepare(
          `SELECT * FROM messages${runSql}${roomSql} ORDER BY sequence DESC LIMIT ?`
        )
        .all(...(runId !== undefined ? [runId] : []), ...(room ? [room] : []), limit)
    : runId === undefined
      ? this.db.prepare('SELECT * FROM messages ORDER BY sequence DESC LIMIT ?').all(limit)
      : // Why: an `(? IS NULL OR run_id = ?)` predicate hides idx_messages_run_sequence and scans the table.
        this.db
          .prepare('SELECT * FROM messages WHERE run_id = ? ORDER BY sequence DESC LIMIT ?')
          .all(runId, limit)
  return exposeMessageListTimestamps(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: SELECT * over messages returns the row shape its schema and MessageRow define, like every row cast in db/.
    list as MessageRow[]
  )
}

// History reads include all messages without marking them read.
export function getAllMessagesForHandle(
  this: OrchestrationDb,
  toHandle: string,
  limit = 100,
  types?: MessageType[],
  runId?: string,
  room?: string
): MessageRow[] {
  const typed = types && types.length > 0
  const typeFilter = typed ? `AND type IN (${types.map(() => '?').join(',')})` : ''
  // Room filter main-side (item 7): NULL-room legacy rows stay visible to every room.
  const roomFilter = room ? 'AND (room IS NULL OR room = ?)' : ''
  return exposeMessageListTimestamps(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: SELECT * over messages returns the row shape its schema and MessageRow define, like every row cast in db/.
    this.db
      .prepare(
        `SELECT * FROM messages WHERE to_handle = ? AND (? IS NULL OR run_id = ?) ${typeFilter} ${roomFilter}
         ORDER BY sequence DESC LIMIT ?`
      )
      .all(
        toHandle,
        runId ?? null,
        runId ?? null,
        ...(typed ? types : []),
        ...(room ? [room] : []),
        limit
      ) as MessageRow[]
  )
}

// Resume after the outbound ask and return only replies addressed to this worker.
export function getThreadMessagesFor(
  this: OrchestrationDb,
  threadId: string,
  toHandle: string,
  afterSequence?: number
): MessageRow[] {
  if (afterSequence !== undefined) {
    return exposeMessageListTimestamps(
      this.db
        .prepare(
          'SELECT * FROM messages WHERE thread_id = ? AND to_handle = ? AND sequence > ? ORDER BY sequence ASC'
        )
        .all(threadId, toHandle, afterSequence) as MessageRow[]
    )
  }
  return exposeMessageListTimestamps(
    this.db
      .prepare('SELECT * FROM messages WHERE thread_id = ? AND to_handle = ? ORDER BY sequence ASC')
      .all(threadId, toHandle) as MessageRow[]
  )
}
