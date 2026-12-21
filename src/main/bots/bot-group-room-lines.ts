// The room's public timeline: main-side writers persist a dispatch's lifecycle as room messages,
// so history, search and replay read them like any post and no reader synthesizes them. Lines are
// idempotent by id, so a crash and replay writes each once.
import type { BotGroupMessage } from '../../shared/bots/bot-group'
import type { BotGroupRuntime } from './bot-group-runtime'

/** One dispatch lifecycle stage of one member turn, written into its room. */
export type RoomLifecycleLine = {
  operationId: string
  botName: string
  stage: 'started' | 'settled'
  /** Settled only: how the turn ended. Absent reads as interrupted. */
  outcome?: 'ok' | 'failed' | 'interrupted'
  threadId?: string
}

function lifecycleLineText(line: RoomLifecycleLine): string {
  return line.stage === 'started'
    ? `${line.botName} took the dispatch`
    : `⚙ ${line.botName} finished — ${line.outcome ?? 'interrupted'}`
}

/** Writes one lifecycle line into `groupId`; null when it was already written or lost a write race
 *  (the message id is unique, so whichever write lands first wins). */
export function appendRoomLifecycleLine(
  groups: BotGroupRuntime,
  groupId: string,
  line: RoomLifecycleLine
): BotGroupMessage | null {
  const id = `lifecycle:${line.operationId}:${line.stage}`
  try {
    if (groups.store.message(id)) {
      return null
    }
    const stored = groups.store.append({
      id,
      groupId,
      ...(line.threadId ? { threadId: line.threadId } : {}),
      author: { kind: 'system', name: line.botName },
      text: lifecycleLineText(line),
      createdAt: Date.now(),
      turns: [],
      lifecycle: {
        operationId: line.operationId,
        stage: line.stage,
        ...(line.outcome ? { outcome: line.outcome } : {})
      }
    })
    groups.changed(groupId)
    return stored
  } catch (error) {
    console.warn('[bot-groups] could not write a room lifecycle line', error)
    return null
  }
}
