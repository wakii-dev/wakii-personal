// Feature C SF-2/§2.4 — main-process side của hand-off @bot: worker tick phát
// hiện mention → TeamChatWorkerHost route về đây → gửi turn vào Chat của bot
// qua runtimeBotChats (runtime bots chỉ sống main; design §2.4 trade-off 6).
// ACK system + kv seat map check nằm ở bot-mention-handoff-host (dùng chung).
import type { BotRunFields } from '../bots/bot-run-message-body'
import { runtimeBotChats } from '../bots/bot-chat-session'
import { requireStructuredHost } from '../bots/bot-structured-host'
import { watchBotTurnEnds } from '../bots/bot-run-turn-watch'
import { createBotMentionHandoffHost } from '../team-chat/bot-mention-handoff-host'
import type { BotMentionHandoffInput } from '../team-chat/bot-mention-tick-section'
import { reconcileBotSeats, type CatalogBot } from '../team-chat/bot-seat-reconcile'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'

export function createTeamChatBotMentionHost(
  runtime: OrcaRuntimeService
): (input: BotMentionHandoffInput) => Promise<void> {
  const chats = runtimeBotChats(runtime)
  // Seat-heal SLICE C — catalog bots đổi (xoá/re-seed) → ghế bot tự sắp lại
  // (re-point trùng tên / gỡ bot chết). Listener giữ snapshot lần trước.
  let previousBots: CatalogBot[] = snapshotCatalog(runtime)
  runtime.onBotsWritten(() => {
    const current = snapshotCatalog(runtime)
    try {
      reconcileBotSeats(current, { previous: previousBots })
    } catch (error) {
      console.log(
        `[team-chat] reconcile ghế bot lỗi: ${(error as Error)?.message || String(error)}`
      )
    }
    previousBots = current
  })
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
      const sent = await chats.sendToSession(bot.id, bot.chatSessionId as string, text, {
        memorySource: parsed.memorySource,
        triggeredBy: parsed.triggeredBy
      })
      // Chỉ turn đã gửi mới có turn-end để watch; refused bỏ qua (ACK như cũ).
      return sent.outcome.kind === 'sent'
        ? {
            sessionId: sent.sessionId,
            clientMessageId: sent.outcome.clientMessageId,
            fingerprint: sent.fingerprint
          }
        : undefined
    },
    // Bridge turn-end → reply room (§2.5): watchBotTurnEnds upstream.
    watchTurnEnds: async () => watchBotTurnEnds(await requireStructuredHost(runtime))
  })
  return host.handleBotMentionHandoff
}

function snapshotCatalog(runtime: OrcaRuntimeService): CatalogBot[] {
  return runtime.bots.list().map((bot) => ({ id: bot.id, name: bot.name }))
}
