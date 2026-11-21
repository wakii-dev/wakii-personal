// Feature C SF-2 — deps production cho bot mention tick section. Worker thread
// đọc kv seat map + tên bot từ bot.json (Bots home) — KHÔNG import runtime bots
// (chỉ sống main process). Hand-off qua seam emit do worker-entry cài
// (postMessage 'bot-mention-handoff' → main host gọi runtimeBotChats).
import { readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { listBotSeats } from './bot-seat-map'
import { isSeatMemoryClaimed } from './seat-memory-tick-section'
import {
  createBotMentionTickSection,
  type BotMentionHandoffInput,
  type BotMentionSeat
} from './bot-mention-tick-section'

type Emit = ((input: BotMentionHandoffInput) => void) | null
let emit: Emit = null

// Debug log seats (chỉ log, không đổi logic): size names index lần build gần nhất —
// maybeTick đọc qua dep namesIndexSize (botSeats luôn chạy trước log trong tick).
let lastNamesIndexSize = 0

/** worker-entry cài lúc boot; host main nhận qua parentPort. */
export function setBotMentionHandoffEmit(fn: Emit): void {
  emit = fn
}

/** id → tên từ bot.json trong các Bots root khả dĩ (thường profile = userData;
 *  profile chuẩn = ~/.orca/bots — botsRootFolder §bot-home). Best-effort: root
 *  thiếu/folder thiếu bot.json bỏ qua, không chết tick. */
function botNamesIndex(): Map<string, string> {
  const names = new Map<string, string>()
  const roots = [join(process.env.ORCA_APP_DATA ?? '', 'bots'), join(homedir(), '.orca', 'bots')]
  for (const root of roots) {
    let entries: { name: string; isDirectory(): boolean }[] = []
    try {
      entries = readdirSync(root, { withFileTypes: true })
    } catch {
      continue // root chưa tồn tại
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }
      try {
        const raw = JSON.parse(readFileSync(join(root, entry.name, 'bot.json'), 'utf8')) as {
          id?: unknown
          name?: unknown
        }
        if (typeof raw.id === 'string' && typeof raw.name === 'string' && !names.has(raw.id)) {
          names.set(raw.id, raw.name)
        }
      } catch {
        // folder dở — bỏ qua
      }
    }
  }
  return names
}

export const botMentionTick = createBotMentionTickSection({
  claimed: isSeatMemoryClaimed,
  botSeats: (room): BotMentionSeat[] => {
    const names = botNamesIndex()
    lastNamesIndexSize = names.size
    const rows = listBotSeats(room)
    console.log(
      `[bot-mention-debug] listBotSeats=${rows.length} namesIndex=${names.size} roots=ORCA_APP_DATA/bots + ~/.orca/bots`
    )
    // Bot không còn trong Bots (đã xoá) → ghế bỏ cũng không route (tên thiếu).
    return rows
      .filter((seat) => names.has(seat.botId))
      .map((seat) => ({ ...seat, name: names.get(seat.botId) as string }))
  },
  namesIndexSize: () => lastNamesIndexSize,
  handoff: (input) => {
    if (emit) {
      emit(input)
    }
    return Promise.resolve()
  }
})
