// HOI-73 — bot chủ động poll open items room (biến bot từ công cụ thành đồng
// đội). Chạy sau bot mention tick, cùng tail JSONL: tin Wakii (owner) chưa có
// reply captain/worker/bot sau đó, hoặc chip [HỎI]/BLOCKED chưa được trả lời
// (parity có độ lệch CỐ Ý so open-items FI-96: poll tính reply của `bot` là
// đã xử lý — để chống re-poll chính tin bot vừa chủ động nhận). Hand-off ghế
// bot ĐẦU TIÊN. Chống loop/lặp 4 lớp: claim per room reuse mention router
// (cùng INSTANCE_HINT — section mention chạy trước trong cùng tick đã giữ
// claim), rate-limit kv pollAt (default 10'/room — hand-off là 1 turn LLM
// đắt), marker pollDoneAt chống re-poll tin cũ, skip tin mention router đã
// route (routedMentionKeys — không double handoff cùng tin). Reply bot role
// bot vẫn bị router skip (anti-loop 2 lớp Feature C giữ nguyên).
import { getTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import {
  BOT_POLL_DONE_PREFIX,
  claimRoom,
  routedMentionKeys,
  type BotMentionHandoffInput,
  type BotMentionSeat
} from './bot-mention-tick-section'

export { BOT_POLL_DONE_PREFIX }

export const BOT_POLL_AT_PREFIX = 'team.chat.bot.pollAt.'

export const BOT_POLL_INTERVAL_MS = 10 * 60 * 1000

export type BotOpenItemsPollDeps = {
  // room arg — parity bot-mention-tick-section (liveness fallback per room).
  claimed: (room: string) => boolean | Promise<boolean>
  botSeats: (room: string) => BotMentionSeat[]
  handoff: (input: BotMentionHandoffInput) => Promise<void>
  pollIntervalMs?: number
  now?: () => number
}

type TailLine = { at: number; from: string; role: string; channel: string; text: string }

export type ParsedLine = { line: TailLine; text: string }

export function parseTailLine(line: string): ParsedLine | null {
  try {
    const raw = JSON.parse(line) as Partial<TailLine>
    if (typeof raw.channel !== 'string' || typeof raw.text !== 'string') {
      return null
    }
    return {
      text: raw.text,
      line: {
        at: Number(raw.at ?? 0),
        from: String(raw.from ?? ''),
        role: String(raw.role ?? ''),
        channel: raw.channel,
        text: raw.text
      }
    }
  } catch {
    return null
  }
}

function readKvNumber(key: string): number {
  return Number(withTeamDbVal((db: TeamDb) => getTeamKv(db, key), 0)) || 0
}

function writeKvNumber(key: string, value: number): void {
  withTeamDbVal((db: TeamDb) => {
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
      key,
      JSON.stringify(value),
      Date.now()
    )
    return true
  }, false)
}

const CHIP_PREFIXES = ['[HỎI]', 'BLOCKED']
const EXCERPT_CAP = 200

/** Open item cổ nhất của room bot có thể nhận: ① tin owner chưa có reply
 *  captain/worker/bot sau đó (UNACK) ② chip [HỎI]/BLOCKED chưa được
 *  captain/owner/bot trả lời. Tin role bot/system + from = tên bot không tính
 *  là item (anti-loop). minAt = marker pollDoneAt — chỉ item MỚI HƠN tin đã
 *  hand-off (poll kế tiếp nhặt tin kế, không kẹt tin cũ; 2 tin cùng ms thì
 *  tin sau bị nuốt cùng marker — tin ghi Date.now(), tie chấp nhận được).
 *  routedKeys: tin mention router ĐÃ route — skip TRONG loop (item cũ routed
 *  không chặn item mới hơn, chống starvation). Null = room sạch. */
export function oldestOpenItem(
  parsed: ParsedLine[],
  room: string,
  botNames: Set<string>,
  minAt = 0,
  routedKeys = new Set<string>()
): TailLine | null {
  const inRoom = parsed
    .filter((p) => p.line.channel === room && p.line.at > minAt)
    .sort((a, b) => a.line.at - b.line.at)
  for (let i = 0; i < inRoom.length; i++) {
    const { line, text } = inRoom[i]
    if (line.role === 'bot' || line.role === 'system' || botNames.has(line.from.toLowerCase())) {
      continue
    }
    if (routedKeys.has(`${room}:${line.at}`)) {
      continue // mention router đã gọi bot tin này — nhặt item kế
    }
    const isOwnerUnack =
      line.role === 'owner' &&
      !inRoom.slice(i + 1).some((p) => ['captain', 'worker', 'bot'].includes(p.line.role))
    const isChipUnanswered =
      line.role !== 'owner' &&
      CHIP_PREFIXES.some((prefix) => text.startsWith(prefix)) &&
      !inRoom.slice(i + 1).some((p) => ['captain', 'owner', 'bot'].includes(p.line.role))
    if (isOwnerUnack || isChipUnanswered) {
      return line
    }
  }
  return null
}

export function createBotOpenItemsPollSection(deps: BotOpenItemsPollDeps): {
  maybeTick: (lines: string[], log: (message: string) => void) => Promise<void>
} {
  const interval = deps.pollIntervalMs ?? BOT_POLL_INTERVAL_MS
  const now = deps.now ?? Date.now
  const maybeTick = async (lines: string[], log: (message: string) => void): Promise<void> => {
    const parsed = lines.map(parseTailLine).filter((p): p is ParsedLine => p !== null)
    const rooms = [...new Set(parsed.map((p) => p.line.channel))]
    for (const room of rooms) {
      if (!(await deps.claimed(room))) {
        continue // mất captain row — mention router thả claim, poll không đụng
      }
      if (!claimRoom(room)) {
        continue // claim giữ bởi instance khác — 0 handoff, 0 marker
      }
      const seats = deps.botSeats(room)
      if (seats.length === 0) {
        continue
      }
      const botNames = new Set(seats.map((seat) => seat.name.toLowerCase()))
      const item = oldestOpenItem(
        parsed,
        room,
        botNames,
        readKvNumber(`${BOT_POLL_DONE_PREFIX}${room}`),
        routedMentionKeys
      )
      if (!item) {
        continue // room sạch — mọi tin đủ điều kiện đã được xử lý/routed
      }
      const at = now()
      if (at - readKvNumber(`${BOT_POLL_AT_PREFIX}${room}`) < interval) {
        continue // rate-limit: 1 hand-off chủ động / interval mỗi room
      }
      writeKvNumber(`${BOT_POLL_AT_PREFIX}${room}`, at)
      const seat = seats[0]
      const excerpt = [...item.text].slice(0, EXCERPT_CAP).join('')
      log(`[bot-poll] room=${room} hand-off ${seat.name} (open item từ ${item.from})`)
      try {
        await deps.handoff({
          room,
          seatId: seat.seatId,
          botId: seat.botId,
          botName: seat.name,
          from: item.from,
          text: `[poll open-items] tin chưa ai phản hồi trong room — chủ động nhận nếu phù hợp, không thì bỏ qua: "${excerpt}"`,
          messageId: `${room}:${item.at}:${item.from}:poll`
        })
        // done-marker SAU handoff thành công — handoff fail → tin được retry
        // sau interval (pollAt đã chặn storm 2s).
        writeKvNumber(`${BOT_POLL_DONE_PREFIX}${room}`, item.at)
      } catch (error: unknown) {
        log(`[bot-poll] hand-off ${seat.name} lỗi: ${(error as Error)?.message || String(error)}`)
      }
    }
  }
  return { maybeTick }
}
