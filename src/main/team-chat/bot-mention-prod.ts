// Feature C SF-2 — deps production cho bot mention tick section. Worker thread
// đọc kv seat map + tên bot từ bot.json (Bots home) — KHÔNG import runtime bots
// (chỉ sống main process). Hand-off qua seam emit do worker-entry cài
// (postMessage 'bot-mention-handoff' → main host gọi runtimeBotChats).
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { listBotSeats, rePointBotSeat } from './bot-seat-map'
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
import { homeDir } from './lib/claude-root.mjs'
import { encodeCwdProject } from './lib/captain-respawn.mjs'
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
  // Seat-heal theo tên: ghế trỏ botId đã chết (bot bị tạo lại với id mới, tên giữ)
  // được trỏ lại sang bot sống có seatId trùng (seatId sinh từ tên bot) TRƯỚC khi
  // lọc — không thì ghế chết không bao giờ được heal dù bot cùng tên đang sống ở host.
  const livingBySeatId = new Map<string, string>()
  for (const [id, name] of names) {
    const seatKey = seatIdForBotName(name)
    if (!livingBySeatId.has(seatKey)) {
      livingBySeatId.set(seatKey, id)
    }
  }
  const healed = rows.map((seat) => {
    if (names.has(seat.botId)) {
      return seat
    }
    const living = livingBySeatId.get(seat.seatId)
    if (!living) {
      return seat
    }
    rePointBotSeat(room, seat.seatId, living)
    console.log(`[bot-mention] seat-heal ${room}/${seat.seatId}: ${seat.botId} → ${living}`)
    return { seatId: seat.seatId, botId: living }
  })
  console.log(
    `[bot-mention-debug] listBotSeats=${rows.length} namesIndex=${names.size} roots=ORCA_APP_DATA/bots + ~/.orca/bots`
  )
  return healed
    .filter((seat) => names.has(seat.botId))
    .map((seat) => ({ ...seat, name: names.get(seat.botId) as string }))
}

/** Cùng quy tắc seatId của room-create: slug tên bot, lowercase. */
function seatIdForBotName(name: string): string {
  const base = name.replace(/\\/g, '/').trim()
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^[-.]+|[-.]+$/g, '')
  return (cleaned || 'room').slice(0, 60).toLowerCase()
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

// Bug 29/11 — gate claimed chỉ nhìn row `workers` name='captain'. Row này MẤT
// khi đổi userData (rebrand orca→wakii 24/11: DB mới sinh, pane captain cũ
// không bao giờ được adopt lại) trong khi captain vẫn trực room — tick skip
// MỌI room, mention @bot không bao giờ handoff. Fallback liveness thật: kv
// captain.session.<room> + transcript jsonl của session được append trong 24h
// (cùng tiêu chí sessionValid của captain-respawn + TTL 24h của
// liveRegistrationOf). Ghế captain đã tắt thật → transcript nguội → gate đóng
// lại như cũ.
const CAPTAIN_SESSION_FRESH_MS = 24 * 60 * 60_000

export async function captainSessionLive(room: string): Promise<boolean> {
  const sess = withTeamDbVal((db: TeamDb) => {
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(`captain.session.${room}`) as
      | { value?: unknown }
      | undefined
    try {
      return JSON.parse(String(row?.value ?? '{}')) as { sessionId?: string; cwd?: string }
    } catch {
      return {}
    }
  }, null)
  if (!sess?.sessionId || !sess.cwd) {
    return false
  }
  const transcript = join(
    process.env.CLAUDE_CONFIG_DIR || join(homeDir(), '.claude'),
    'projects',
    encodeCwdProject(sess.cwd),
    `${sess.sessionId}.jsonl`
  )
  try {
    if (Date.now() - statSync(transcript).mtimeMs < CAPTAIN_SESSION_FRESH_MS) {
      return true
    }
  } catch {
    return false
  }
  // Transcript nguội >24h chỉ nói session idle — captain pane còn sống vẫn trực room: route tiếp.
  // Pane cũng đã mất: thả claim (tick releaseClaim) và báo room, không im lặng.
  const pane = await liveCaptainPane(room)
  if (pane) {
    return true
  }
  console.warn(
    `[bot-mention] captain session room=${room} nguội >24h và pane captain đã mất — thả claim`
  )
  return false
}

export const claimedForBotMention = async (room: string): Promise<boolean> =>
  isSeatMemoryClaimed() || (await captainSessionLive(room))

export const botMentionTick = createBotMentionTickSection({
  claimed: claimedForBotMention,
  botSeats,
  namesIndexSize: () => lastNamesIndexSize,
  handoff: emitHandoff,
  captainLive,
  lastMessageAt
})

// HOI-73 — poll open items chủ động: cùng seam/botSeats/handoff của mention
// router, chạy sau nó trong tick (claim per room reuse INSTANCE_HINT).
export const botOpenItemsPollTick = createBotOpenItemsPollSection({
  claimed: claimedForBotMention,
  botSeats,
  handoff: emitHandoff
})
