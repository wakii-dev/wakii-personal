// Feature C SF-2 seam + SF-3 — host-side hand-off (main process, 1 writer:
// runtime bots chỉ sống main, worker tick gọi qua seam IPC — design
// 2026-11-21-design-feature-c.md §2.4/§2.5 + §3). Host đọc kv seat map xác nhận
// ghế, gửi turn với provenance BotRunFields upstream có sẵn, ACK system, và
// appendBotRoomReply cho tin tổng hợp turn-end (role 'bot', cap 2000).
import { botMessageBody } from '../bots/bot-chat-session'
import type { Bot } from '../../shared/bot-types'
import { getBotSeatBotId } from './bot-seat-map'
import { insertMessage, withTeamDb } from './lib/team-db.mjs'

export type BotMentionHandoffHostDeps = {
  getBot: (botId: string) => Bot | null
  sendTurn: (bot: Bot, body: unknown) => Promise<void>
}

type HandoffInput = {
  room: string
  seatId: string
  botId: string
  botName: string
  from: string
  text: string
  messageId: string
}

function appendSystem(room: string, text: string): void {
  withTeamDb((db) => {
    insertMessage(db, { room, from: 'system', role: 'system', text, at: Date.now() })
  })
}

export function createBotMentionHandoffHost(deps: BotMentionHandoffHostDeps): {
  handleBotMentionHandoff: (input: HandoffInput) => Promise<void>
} {
  return {
    handleBotMentionHandoff: async (input: HandoffInput): Promise<void> => {
      // Ghế đã gỡ (kv map miss) → no-op im: 0 sendTurn, 0 ACK.
      const mappedBotId = getBotSeatBotId(input.room, input.seatId)
      console.log(
        `[bot-mention-debug] main handler bắt đầu mapHit=${mappedBotId === input.botId} bot=${deps.getBot(input.botId)?.name ?? 'null'} chatSessionId=${deps.getBot(input.botId)?.chatSessionId || 'rỗng'}`
      )
      if (mappedBotId !== input.botId) {
        console.log(
          `[bot-mention-debug] return sớm: map miss mapped=${mappedBotId} expect=${input.botId}`
        )
        return
      }
      const bot = deps.getBot(input.botId)
      if (!bot) {
        console.log(`[bot-mention-debug] return sớm: bot null botId=${input.botId}`)
        return
      }
      if (!bot.chatSessionId) {
        // Tick KHÔNG tự tạo Chat session (trade-off §7.3) — báo và dừng.
        console.log(`[bot-mention-debug] return sớm: chưa có chatSessionId bot=${input.botName}`)
        appendSystem(input.room, `🤖 ${input.botName} chưa có Chat — mở Bots để khởi tạo`)
        return
      }
      const body = botMessageBody(`[room #${input.room} từ ${input.from}] ${input.text}`, {
        memorySource: 'team-chat-room',
        triggeredBy: {
          source: 'team-chat',
          event: 'team-chat-mention',
          actor: input.from,
          place: `#${input.room}`
        }
      })
      await deps.sendTurn(bot, body)
      appendSystem(input.room, `🤖 đã gọi ${input.botName} — trả lời trong room sau khi xử lý`)
    }
  }
}

const REPLY_EXCERPT_CAP = 2000

/** Tin tổng hợp turn-end của bot vào room (§2.5 — 1 tin/turn, không stream):
 *  excerpt cap 2000 + provenance chip dòng cuối. Cap cắt theo code point
 *  ([...excerpt]) — emoji/surrogate pair ở mép cắt không vỡ. */
export function appendBotRoomReply(msg: { room: string; botName: string; excerpt: string }): void {
  const chip = `(từ #${msg.room} · chờ @${msg.botName} để gọi lại)`
  const excerpt = [...msg.excerpt].slice(0, REPLY_EXCERPT_CAP).join('')
  withTeamDb((db) => {
    insertMessage(db, {
      room: msg.room,
      from: msg.botName,
      role: 'bot',
      text: `${excerpt}\n${chip}`,
      at: Date.now()
    })
  })
}
