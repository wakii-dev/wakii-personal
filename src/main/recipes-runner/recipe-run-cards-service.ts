import { runtimeBotGroups } from '../bots/bot-group-runtime'
import { runtimeBotChats } from '../bots/bot-chat-session'
import { appendOrcaChatCard } from '../runtime/orca-chat-card'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { readRecipeRunCardSummaries } from './recipe-run-card-view'
import { resolveRecipeRunChatTarget } from './recipe-run-chat-card-target'
import { createRecipeRunChatCards } from './recipe-run-chat-cards'
import { resolveTeamChatDbPath } from './recipe-run-db-path'

// R2.1a — wiring card workflow vào app: poll DB recipe (chain path như team-orch,
// configure-process đã set ORCA_APP_DATA) → neo card vào chat đích (group room
// → reply bot → fallback captain). File này CHỈ app main nạp; CLI không kéo
// dependencies bots/runtime (CLI_MAIN_ENTRY_NAMES không đăng ký).

export type RecipeRunCardsService = ReturnType<typeof createRecipeRunChatCards>

export function startRecipeRunCardsService(runtime: OrcaRuntimeService): RecipeRunCardsService {
  return createRecipeRunChatCards({
    readViews: () => readRecipeRunCardSummaries(resolveTeamChatDbPath()),
    resolveChat: async (room) => {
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
        if (target.chatSessionId) {
          return target.chatSessionId
        }
        // Captain room chưa từng mở Home Chat: mở tại chỗ (at-rest, không kích
        // agent) để run có nơi neo card; lượt sau chatSessionId đã lưu sẵn.
        return await runtimeBotChats(runtime)
<<<<<<< HEAD
          .withChat(target.botId, (sessionId) => sessionId)
=======
          .withChat(target.botId, 'owner', (sessionId) => sessionId)
>>>>>>> features/embedded-recipe-r0
          .catch((error: unknown) => {
            console.warn(`[recipes] could not open a chat for room ${room}:`, error)
            return null
          })
      } catch (error) {
        console.warn(`[recipes] card target for room ${room} failed:`, error)
        return null
      }
    },
    appendCard: (sessionId, item) =>
      appendOrcaChatCard(sessionId, item, `workflow-run card ${item.runId}`)
  })
}
