// Feature C SF-2 seam + SF-3 — host-side hand-off (main process, 1 writer:
// runtime bots chỉ sống main, worker tick gọi qua seam IPC — design
// 2026-11-21-design-feature-c.md §2.4/§2.5 + §3). Host đọc kv seat map xác nhận
// ghế, gửi turn với provenance BotRunFields upstream có sẵn, ACK system, và
// appendBotRoomReply cho tin tổng hợp turn-end (role 'bot', cap 2000).
import { botMessageBody } from '../bots/bot-run-message-body'
import type { BotRunFields } from '../bots/bot-chat-session'
import type { BotRunSend, BotTurnEnd, BotTurnWatch } from '../bots/bot-run-turn-watch'
import type { Bot } from '../../shared/bot-types'
import { getBotSeatBotId, rePointBotSeat } from './bot-seat-map'
import { botNamesIndex } from './bot-names-index'
import { insertMessage, withTeamDb, bumpCronRespawn, failAutonomyTicket } from './lib/team-db.mjs'
import { AUTONOMY_SENDER, autonomyTicketIdFromText } from './lib/autonomy-handoff.mjs'

export type BotMentionHandoffHostDeps = {
  getBot: (botId: string) => Bot | null
  /** Trả send (session + clientMessageId + fingerprint) để watch đúng turn của send này; void = không watch. */
  sendTurn: (bot: Bot, body: unknown) => Promise<BotRunSend | void>
  /** Seam turn-end (watchBotTurnEnds upstream); thiếu = không reply room (host cũ). */
  watchTurnEnds?: () => BotTurnWatch | Promise<BotTurnWatch>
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

/** Bot sống cùng tên (uid khác uid chết) từ Bots root; null = không có ứng
 *  viên. getBot phải xác nhận sống — dir bot.json có thể là rác cũ. */
function findSameNameBot(
  deps: Pick<BotMentionHandoffHostDeps, 'getBot'>,
  input: Pick<HandoffInput, 'botId' | 'botName'>
): Bot | null {
  for (const [uid, name] of botNamesIndex()) {
    if (uid === input.botId || name !== input.botName) {
      continue
    }
    const candidate = deps.getBot(uid)
    if (candidate) {
      return candidate
    }
  }
  return null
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
      let bot = deps.getBot(input.botId)
      if (!bot) {
        // Seat-heal SLICE B — ghế trỏ uid bot đã chết: còn bot CÙNG TÊN sống
        // (tra botNamesIndex) → re-point + chạy tiếp hand-off với bot mới;
        // không → tin ⚠️ và giữ hành vi no-op im.
        const healed = findSameNameBot(deps, input)
        if (!healed) {
          console.log(
            `[bot-mention-debug] heal không có bot cùng tên: botId=${input.botId} tên=${input.botName}`
          )
          appendSystem(
            input.room,
            `⚠️ ghế @${input.botName} trỏ bot không còn tồn tại — không có bot cùng tên để hồi phục`
          )
          return
        }
        rePointBotSeat(input.room, input.seatId, healed.id)
        appendSystem(
          input.room,
          `🔁 ghế @${input.botName} re-point sang bot mới (${healed.id}) — hand-off chạy tiếp`
        )
        console.log(`[bot-mention-debug] heal ${input.botId} → ${healed.id}`)
        bot = healed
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
      // Watch tạo TRƯỚC send (contract upstream); host gọi handler fire-and-forget
      // nên await turn-end ở đây không chặn tick.
      const watch = (await deps.watchTurnEnds?.()) ?? null
      let send: BotRunSend | void = undefined
      try {
        send = await deps.sendTurn(bot, body)
      } finally {
        if (!send) {
          watch?.dispose()
        }
      }
      appendSystem(input.room, `🤖 đã gọi ${input.botName} — trả lời trong room sau khi xử lý`)
      if (!watch || !send) {
        return
      }
      let ended: BotTurnEnd | null
      try {
        ended = await watch.next(send)
      } catch (error) {
        console.log(
          `[bot-mention] turn-end ${input.room} lỗi: ${(error as Error)?.message || String(error)}`
        )
        ended = null
      }
      const run = body as Pick<BotRunFields, 'memorySource' | 'triggeredBy'>
      const excerpt = ended ? turnEndRoomReply(input.room, run, ended) : null
      if (excerpt) {
        appendBotRoomReply({ room: input.room, botName: input.botName, excerpt })
      } else {
        const why = !ended
          ? 'lỗi watch'
          : 'unavailable' in ended
            ? ended.unavailable
            : 'không provenance room / reply rỗng'
        console.log(`[bot-mention] turn-end ${input.room} không post (${why})`)
      }
      // Autonomy v2 SLICE 2 — turn FAIL trên hand-off autonomy (tin có marker
      // id=<ticketId>) → ticket attempts+1 về queued (cap 2 → blocked) +
      // bump respawn để cron tick claim lại sớm. Turn success → bot tự update
      // tickets DB lifecycle qua CLI, host không đụng.
      const autonomyTicketId =
        run.triggeredBy?.actor === AUTONOMY_SENDER ? autonomyTicketIdFromText(input.text) : null
      if (autonomyTicketId && ended && !('unavailable' in ended) && ended.outcome !== 'success') {
        const reason = `bot turn fail (${ended.outcome})${ended.error ? `: ${ended.error}` : ''}`
        withTeamDb((db) => {
          failAutonomyTicket(db, autonomyTicketId, reason)
          bumpCronRespawn(db, input.room)
        })
        console.log(`[bot-mention] autonomy ticket ${autonomyTicketId} fail → requeue (${reason})`)
      }
    }
  }
}

const REPLY_EXCERPT_CAP = 2000

/** Excerpt tin room cho turn-end của bot; null = không post. Chỉ turn mang provenance
 *  room (hand-off ghi memorySource 'team-chat-room' + place #room) mới về room —
 *  turn ngoài room (Slack, automation) đi đường riêng. Unavailable = không lấy reply
 *  turn khác thay (bot-run-results). */
export function turnEndRoomReply(
  room: string,
  run: Pick<BotRunFields, 'memorySource' | 'triggeredBy'> | undefined,
  ended: BotTurnEnd
): string | null {
  if (run?.memorySource !== 'team-chat-room' || run.triggeredBy?.place !== `#${room}`) {
    return null
  }
  if ('unavailable' in ended) {
    return null
  }
  if (ended.outcome !== 'success') {
    return `⚠ turn kết thúc ${ended.outcome}${ended.error ? ` — ${ended.error}` : ''}`
  }
  return ended.message.trim() || null
}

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
