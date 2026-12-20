// Recipe Run = Item wiring (orca-runtime): same poll seam as recipe-run-cards-service,
// but items live in the botItems store, which runs SQL in a db worker (async remote).
import type { DatabaseSync } from 'node:sqlite'

import { runtimeBotGroups } from '../bots/bot-group-runtime'
import { runtimeBotChats } from '../bots/bot-chat-session'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { readRecipeRunCardSummaries, readRecipeRunCardView } from './recipe-run-card-view'
import { resolveRecipeRunChatTarget } from './recipe-run-chat-card-target'
import {
  getRecipeRunItemMapping,
  openRecipeRunItemsDb,
  setRecipeRunItemMapping
} from './recipe-run-items-mapping'
import { createRecipeRunItems } from './recipe-run-items-service'
import { resolveTeamChatDbPath } from './recipe-run-db-path'

const DAY_MS = 24 * 60 * 60 * 1000
const STALE_MS = 10 * 60 * 1000
// Keep the polling window bounded: only runs younger than a day surface items.
const MAX_RUN_AGE_MS = DAY_MS

/** Last settled step time for a run (null when the table is old/absent or the run has none). */
function lastSettledAt(db: DatabaseSync, runId: string): number | null {
  try {
    const row = db
      .prepare('SELECT MAX(settled_at) AS la FROM recipe_step_runs WHERE run_id = ?')
      .get(runId) as { la: number | null } | undefined
    return row?.la ?? null
  } catch {
    return null
  }
}

/** Starts the run→item sync service against the runtime's botItems host. */
export function startRecipeRunItemsService(runtime: OrcaRuntimeService) {
  const db = openRecipeRunItemsDb(resolveTeamChatDbPath())
  return createRecipeRunItems({
    readViews: () => {
      const now = Date.now()
      return readRecipeRunCardSummaries(resolveTeamChatDbPath()).filter(
        (view) => now - view.startedAt < MAX_RUN_AGE_MS
      )
    },
    readRunView: (runId) => readRecipeRunCardView(resolveTeamChatDbPath(), { runId }),
    loadMapping: (runId) => getRecipeRunItemMapping(db, runId),
    saveMapping: (runId, uid, lastStatus, now) =>
      setRecipeRunItemMapping(db, runId, uid, lastStatus, now),
    resolveTarget: async (room) => {
      try {
        const target = resolveRecipeRunChatTarget({
          room,
          bots: runtime.bots.list().map((bot) => ({
            id: bot.id,
            name: bot.name,
            chatSessionId: bot.chatSessionId
          })),
          groups: runtimeBotGroups(runtime)
            .store.list()
            .map((group) => ({ name: group.name, replyMode: group.replyMode }))
        })
        if (!target) {
          return null
        }
        // Captain room chưa từng mở Home Chat: mở at-rest Home owner như caller khác.
        const chatId = await runtimeBotChats(runtime)
          .withChat(target.botId, 'owner', (sessionId) => sessionId)
          .catch((error: unknown) => {
            console.warn(`[recipes] could not open a chat for room ${room}:`, error)
            return null
          })
        return chatId ? { botId: target.botId, chatId } : null
      } catch (error) {
        console.warn(`[recipes] item target for room ${room} failed:`, error)
        return null
      }
    },
    addItem: async (target, input, why, now) => {
      const out = await runtime.botItems.store(false).orcaAdd(
        {
          ownerBotId: target.botId,
          chatId: target.chatId,
          source: { kind: 'automation', title: null },
          title: input.title,
          description: input.description,
          status: 'working',
          links: []
        },
        why,
        now
      )
      return out.uid
    },
    comment: (uid, text, why, now) => {
      void runtime.botItems.store(false).orcaComment(uid, text, why, now)
    },
    wait: (uid, note, why, now) => {
      void runtime.botItems.store(false).orcaWait(uid, note, why, now)
    },
    needsYou: (uid, question, why, now) => {
      void runtime.botItems.store(false).orcaNeedsYou(uid, question, why, now)
    },
    closeItem: (uid, note, why, now) => {
      void runtime.botItems.store(false).orcaClose(uid, note, why, now)
    },
    lastActivity: (runId) => lastSettledAt(db, runId),
    staleMs: STALE_MS
  })
}
