// Feature C SF-2/§2.4 — main-process side của hand-off @bot: worker tick phát
// hiện mention → TeamChatWorkerHost route về đây → gửi turn vào Chat của bot
// qua runtimeBotChats (runtime bots chỉ sống main; design §2.4 trade-off 6).
// ACK system + kv seat map check nằm ở bot-mention-handoff-host (dùng chung).
import { runtimeBotChats, type BotRunFields } from '../bots/bot-chat-session'
import { createBotMentionHandoffHost } from '../team-chat/bot-mention-handoff-host'
import type { BotMentionHandoffInput } from '../team-chat/bot-mention-tick-section'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

export function createTeamChatBotMentionHost(
  runtime: OrcaRuntimeService
): (input: BotMentionHandoffInput) => Promise<void> {
  const chats = runtimeBotChats(runtime)
  const host = createBotMentionHandoffHost({
    getBot: (botId) => runtime.bots.list().find((bot) => bot.id === botId) ?? null,
    sendTurn: async (bot, body) => {
      const parsed = body as {
        blocks: { type: string; text: string }[]
        memorySource?: string
        triggeredBy?: BotRunFields['triggeredBy']
      }
      const text = parsed.blocks.find((block) => block.type === 'text')?.text ?? ''
      // Bot đã có Chat (host đã gate chatSessionId) — gửi đúng session đó.
      await chats.sendToSession(bot.id, bot.chatSessionId as string, text, {
        memorySource: parsed.memorySource,
        triggeredBy: parsed.triggeredBy
      })
    }
  })
  return host.handleBotMentionHandoff
}
