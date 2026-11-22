// Feature C SF-2 — deps production cho bot mention tick section. Worker thread
// đọc kv seat map + tên bot từ bot.json (Bots home) — KHÔNG import runtime bots
// (chỉ sống main process). Hand-off qua seam emit do worker-entry cài
// (postMessage 'bot-mention-handoff' → main host gọi runtimeBotChats).
import { listBotSeats } from './bot-seat-map'
import { botNamesIndex } from './bot-names-index'
import { isSeatMemoryClaimed } from './seat-memory-tick-section'
import {
  createBotMentionTickSection,
  type BotMentionHandoffInput,
  type BotMentionSeat
} from './bot-mention-tick-section'
import { createBotOpenItemsPollSection } from './bot-open-items-poll-section'
import { liveCaptainPane } from './team-chat-worker-router'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

type Emit = ((input: BotMentionHandoffInput) => void) | null
let emit: Emit = null

// Debug log seats (chỉ log, không đổi logic): size names index lần build gần nhất —
// maybeTick đọc qua dep namesIndexSize (botSeats luôn chạy trước log trong tick).
let lastNamesIndexSize = 0

/** worker-entry cài lúc boot; host main nhận qua parentPort. */
export function setBotMentionHandoffEmit(fn: Emit): void {
  emit = fn
}

function emitHandoff(input: BotMentionHandoffInput): Promise<void> {
  if (emit) {
    emit(input)
  }
  return Promise.resolve()
}

// Ghế bot có tên trong Bots root mới route (bot đã xoá → ghế bỏ cũng không route).
// Export cho autonomy cron hand-off (SLICE 2) đọc seat map cùng 1 nguồn.
export function botSeats(room: string): BotMentionSeat[] {
  const names = botNamesIndex()
  lastNamesIndexSize = names.size
  const rows = listBotSeats(room)
  console.log(
    `[bot-mention-debug] listBotSeats=${rows.length} namesIndex=${names.size} roots=ORCA_APP_DATA/bots + ~/.orca/bots`
  )
  return rows
    .filter((seat) => names.has(seat.botId))
    .map((seat) => ({ ...seat, name: names.get(seat.botId) as string }))
}

// CAPTAIN-OFFLINE HOLD + ACK 3 nhịp — captain pane sống dùng chung nguồn với
// routeOwnerMessages (router); lastMessageAt mirror query watchdog
// (MAX(ts) messages WHERE room + sender + ts > mốc invoke).
const captainLive = async (room: string): Promise<boolean> => Boolean(await liveCaptainPane(room))

const lastMessageAt = (room: string, sender: string, since: number): number =>
  Number(
    (
      withTeamDbVal(
        (db: TeamDb) =>
          db
            .prepare('SELECT MAX(ts) AS t FROM messages WHERE room = ? AND sender = ? AND ts > ?')
            .get(room, sender, since),
        null
      ) as { t?: unknown } | null
    )?.t
  ) || 0

export const botMentionTick = createBotMentionTickSection({
  claimed: isSeatMemoryClaimed,
  botSeats,
  namesIndexSize: () => lastNamesIndexSize,
  handoff: emitHandoff,
  captainLive,
  lastMessageAt
})

// HOI-73 — poll open items chủ động: cùng seam/botSeats/handoff của mention
// router, chạy sau nó trong tick (claim per room reuse INSTANCE_HINT).
export const botOpenItemsPollTick = createBotOpenItemsPollSection({
  claimed: isSeatMemoryClaimed,
  botSeats,
  handoff: emitHandoff
})
