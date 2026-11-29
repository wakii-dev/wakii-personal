// Feature C SF-2 + SF-5 — mention router tick section (design
// 2026-11-21-design-feature-c.md §2 + §6). Chạy sau routeOwnerMessages, cùng
// tail JSONL, marker riêng per room team.chat.bot.seenAt.<room> (pattern
// CAPTAIN_SEEN_KEY — tin giữa 2 restart không nuốt, tin đã route không lặp).
// Detect REUSE pure parser botGroupMentions; hand-off qua deps seam (worker
// thread KHÔNG import runtime bots). Claim per room INSERT OR IGNORE chặn
// instance thứ 2 route trùng; mất captain row → xoá claim (HOI-58 parity).
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { botGroupMentions } from '../../shared/bots/bot-group-mentions'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'
import { AUTONOMY_SENDER } from './lib/autonomy-handoff.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import {
  BOT_ACK_PENDING_PREFIX,
  BOT_ACK_WINDOW_MS,
  postSystem,
  readOwnerQueue,
  recordAckPending,
  writeOwnerQueue
} from './bot-mention-hold-ack'

export const BOT_SEEN_KEY_PREFIX = 'team.chat.bot.seenAt.'
export const BOT_CLAIM_KEY_PREFIX = 'team.chat.bot.claim.'

// Key '<room>:<at>' tin ĐÃ route mention (in-process) — HOI-73 poll open items
// skip tin này (tránh double handoff: mention gọi bot, 2s sau poll gọi lại
// cùng tin chưa có reply). Cap 500 keys chống phình session dài; kèm marker
// bền vững kv pollDoneAt (forward-only) — evict/đổi instance vẫn không re-poll
// tin mention đã route.
export const routedMentionKeys = new Set<string>()

export const BOT_POLL_DONE_PREFIX = 'team.chat.bot.pollDoneAt.'

function rememberRouted(room: string, at: number): void {
  routedMentionKeys.add(`${room}:${at}`)
  if (routedMentionKeys.size > 500) {
    for (const key of [...routedMentionKeys].slice(0, 250)) {
      routedMentionKeys.delete(key)
    }
  }
  const key = `${BOT_POLL_DONE_PREFIX}${room}`
  const cur = Number(withTeamDbVal((db: TeamDb) => getTeamKv(db, key), 0)) || 0
  if (at > cur) {
    withTeamDbVal((db: TeamDb) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        key,
        JSON.stringify(at),
        Date.now()
      )
      return true
    }, false)
  }
}

export type BotMentionHandoffInput = {
  room: string
  seatId: string
  botId: string
  botName: string
  from: string
  text: string
  messageId: string
}

export type BotMentionSeat = { seatId: string; botId: string; name: string }

export type BotMentionTickDeps = {
  // room arg — liveness fallback (captain session kv) kiểm TRỰC TIẾP room,
  // không giả "room nào có captain row là room nào cũng claim".
  claimed: (room: string) => boolean | Promise<boolean>
  botSeats: (room: string) => BotMentionSeat[]
  namesIndexSize?: () => number
  handoff: (input: BotMentionHandoffInput) => Promise<void>
  /** Captain pane sống của room — thiếu dep = coi captain luôn online (test cũ giữ nguyên). */
  captainLive?: (room: string) => Promise<boolean>
  /** Tin mới nhất của sender trong room sau mốc; thiếu dep = coi đã ACK. */
  lastMessageAt?: (room: string, sender: string, since: number) => number | Promise<number>
  /** Đồng hồ bơm test — mặc định Date.now. */
  now?: () => number
}

type TailLine = { at: number; from: string; role: string; channel: string; text: string }

// Instance hint trong claim value ('<ts> <hint>') — cùng process = cùng hint
// (section mới tạo lại vẫn đọc ra claim CỦA MÌNH); app instance khác = process
// khác = hint khác → skip. Test nhiều section trong 1 process chia sẻ hint.
const INSTANCE_HINT = createNonSecureContextUuid()

function seenKey(room: string): string {
  return `${BOT_SEEN_KEY_PREFIX}${room}`
}

function claimKey(room: string): string {
  return `${BOT_CLAIM_KEY_PREFIX}${room}`
}

function readSeenAt(room: string): number {
  return Number(withTeamDbVal((db: TeamDb) => getTeamKv(db, seenKey(room)), 0)) || 0
}

function advanceSeenAt(room: string, at: number): void {
  withTeamDbVal((db: TeamDb) => {
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
      seenKey(room),
      JSON.stringify(at),
      Date.now()
    )
    return true
  }, false)
}

// Claim nấu (instance giữ claim chết mà không thả) → xoá + skip tick này,
// tick kế instance sống nhận. Heartbeat: tick 2s, claim refresh mỗi route.
// 2 phút = 60 tick 2s — dự an toàn, room tự phục vụ nhanh khi instance chết giữ claim.
const CLAIM_STALE_MS = 2 * 60 * 1000

/** Claim per room: INSERT OR IGNORE — absent thì nhận; value có hint của mình →
 *  đã là claim mình. Claim nấu (ts cũ quá CLAIM_STALE_MS) hoặc claimed mất →
 *  xoá cho instance sống nhận, tick này vẫn skip (0 handoff, 0 marker).
 *  Export cho tick section khác cùng instance reuse (bot open-items poll HOI-73). */
export function claimRoom(room: string): boolean {
  return (
    withTeamDbVal((db: TeamDb) => {
      const inserted = db
        .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
        .run(claimKey(room), JSON.stringify(`${Date.now()} ${INSTANCE_HINT}`), Date.now())
      if (inserted.changes > 0) {
        return true // claim trống lần đầu — nhận
      }
      const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(claimKey(room)) as
        | { value?: unknown }
        | undefined
      let value = ''
      try {
        value = String(JSON.parse(String(row?.value ?? '')))
      } catch {
        value = String(row?.value ?? '')
      }
      if (value.endsWith(INSTANCE_HINT)) {
        return true
      }
      const ts = Number(value.split(' ')[0])
      if (Number.isFinite(ts) && Date.now() - ts > CLAIM_STALE_MS) {
        db.prepare('DELETE FROM kv WHERE key = ?').run(claimKey(room))
      }
      return false
    }, false) === true
  )
}

function releaseClaim(room: string): void {
  withTeamDbVal((db: TeamDb) => {
    db.prepare('DELETE FROM kv WHERE key = ?').run(claimKey(room))
    return true
  }, false)
}

function parseLine(line: string): TailLine | null {
  try {
    const raw = JSON.parse(line) as Partial<TailLine>
    if (typeof raw.channel !== 'string' || typeof raw.text !== 'string') {
      return null
    }
    return {
      at: Number(raw.at ?? 0),
      from: String(raw.from ?? ''),
      role: String(raw.role ?? ''),
      channel: raw.channel,
      text: raw.text
    }
  } catch {
    return null
  }
}

export function createBotMentionTickSection(deps: BotMentionTickDeps): {
  maybeTick: (lines: string[], log: (message: string) => void) => Promise<void>
} {
  const captainLive = deps.captainLive ?? (async () => true)
  const lastMessageAt = deps.lastMessageAt ?? (() => Number.POSITIVE_INFINITY)
  const now = deps.now ?? (() => Date.now())
  const maybeTick = async (lines: string[], log: (message: string) => void): Promise<void> => {
    const parsed = lines
      .map(parseLine)
      .filter((line): line is TailLine => line !== null && line.at > 0)
    const rooms = [...new Set(parsed.map((line) => line.channel))]
    for (const room of rooms) {
      if (!(await deps.claimed(room))) {
        // Mất captain row → thả claim cho instance sống nhận (HOI-58 parity),
        // không route, không advance marker.
        releaseClaim(room)
        continue
      }
      if (!claimRoom(room)) {
        log(`[bot-mention] claim ${room} giữ bởi instance khác — bỏ qua`)
        continue // 0 handoff, 0 advance marker
      }
      // CAPTAIN-OFFLINE HOLD — captain quay lại online → chuyển tin chờ vào
      // room cho captain rồi xoá hàng chờ. Captain vẫn offline → giữ nguyên.
      const queued = readOwnerQueue(room)
      if (queued.length > 0 && (await captainLive(room))) {
        for (const q of queued) {
          postSystem(room, `📥 [tin chờ khi captain offline] ${q.from}: ${q.text}`)
        }
        postSystem(room, `📥 Đã chuyển ${queued.length} tin chờ vào room cho captain.`)
        writeOwnerQueue(room, [])
        log(`[bot-mention] flush ${queued.length} tin chờ owner của #${room} cho captain`)
      }
      const seats = deps.botSeats(room)
      // Debug log seats (chỉ log, không đổi logic): thấy seats rỗng hay có khi tick có mention candidate.
      if (
        parsed.some(
          (line) =>
            line.channel === room &&
            line.role !== 'bot' &&
            line.role !== 'system' &&
            line.text.includes('@')
        )
      ) {
        log(
          `[bot-mention-debug] room=${room} seats=${JSON.stringify(seats)} namesIndex=${deps.namesIndexSize?.() ?? 0} tailLines=${parsed.length}`
        )
      }
      if (seats.length === 0) {
        // Không ghế bot vẫn advance marker — tin cũ không route lặp khi ghế vào sau.
        advanceSeenAt(room, Math.max(...parsed.filter((l) => l.channel === room).map((l) => l.at)))
        continue
      }
      const seenAt = readSeenAt(room)
      const members = seats.map((seat) => ({ id: seat.botId, name: seat.name }))
      const botNames = new Set(seats.map((seat) => seat.name.toLocaleLowerCase()))
      let maxAt = seenAt
      for (const line of parsed) {
        if (line.channel !== room || line.at <= seenAt) {
          continue
        }
        maxAt = Math.max(maxAt, line.at)
        // Anti-loop 2 lớp: tin role bot/system + tin from = tên bot đều skip —
        // RIỆNG sender whitelist AUTONOMY_SENDER thoát skip role: autonomy cron
        // post tin hand-off @bot kích ticket (Autonomy v2 SLICE 2); botNames
        // anti-loop giữ nguyên (autonomy không phải tên bot).
        if (
          line.role === 'bot' ||
          (line.role === 'system' && line.from !== AUTONOMY_SENDER) ||
          botNames.has(line.from.toLocaleLowerCase())
        ) {
          continue
        }
        // @everyone bỏ qua (room team-chat không có @everyone v1 — ids=[]).
        const mentions = botGroupMentions(line.text, members, ['everyone'])
        const routed = new Set<string>()
        for (const mention of mentions) {
          if (mention.match !== 'member') {
            continue
          }
          for (const seat of seats) {
            if (mention.ids.includes(seat.botId) && !routed.has(seat.botId)) {
              routed.add(seat.botId)
              rememberRouted(room, line.at)
              log(
                `[bot-mention-debug] emit handoff seat=${seat.name} room=${room} from=${line.from}`
              )
              // CAPTAIN-OFFLINE HOLD — tin OWNER khi captain offline KHÔNG gọi
              // bot thay (sự cố 16:41 22/11): vào hàng chờ + tin system; captain
              // online sẽ flush. Tin worker/bot (role khác) route như cũ.
              if (line.role === 'owner' && !(await captainLive(room))) {
                const queue = readOwnerQueue(room)
                queue.push({ at: line.at, from: line.from, text: line.text })
                writeOwnerQueue(room, queue)
                postSystem(
                  room,
                  `📨 tin Wakii đang chờ captain online — chưa gọi @${seat.name} thay captain.`
                )
                log(`[bot-mention] hold tin owner #${room} — captain offline, không gọi bot`)
                continue
              }
              await deps
                .handoff({
                  room,
                  seatId: seat.seatId,
                  botId: seat.botId,
                  botName: seat.name,
                  from: line.from,
                  text: line.text,
                  messageId: `${room}:${line.at}:${line.from}`
                })
                .then(() => {
                  // ACK 3 nhịp — ghi mốc invoke để tick sau enforce bot ACK.
                  recordAckPending(room, seat.name, now())
                })
                .catch((error: unknown) => {
                  log(
                    `[bot-mention] handoff ${seat.name} lỗi: ${(error as Error)?.message || String(error)}`
                  )
                })
            }
          }
        }
      }
      if (maxAt > seenAt) {
        advanceSeenAt(room, maxAt)
      }
      // ACK 3 nhịp — enforce router: pending quá BOT_ACK_WINDOW_MS mà không có
      // tin sender=tên bot sau mốc invoke → post system ⚠; có ACK hoặc chưa
      // đủ hạn → giữ/xoá pending tương ứng.
      const ackKey = `${BOT_ACK_PENDING_PREFIX}${room}`
      const pending = withTeamDbVal(
        (db: TeamDb) => getTeamKv(db, ackKey),
        null as unknown
      ) as Record<string, number> | null
      if (pending && typeof pending === 'object') {
        const tickNow = now()
        const remain: Record<string, number> = {}
        for (const [botName, invokedAt] of Object.entries(pending)) {
          if (tickNow - invokedAt < BOT_ACK_WINDOW_MS) {
            remain[botName] = invokedAt
            continue
          }
          const last = await lastMessageAt(room, botName, invokedAt)
          if (last > invokedAt) {
            continue // bot đã ACK trong cửa sổ
          }
          postSystem(room, `⚠ @${botName} chưa ACK — kiểm bot`)
          log(`[bot-mention] ${botName} #${room} không ACK trong 2'`)
        }
        withTeamDbVal((db: TeamDb) => {
          setTeamKv(db, ackKey, remain)
          return true
        }, false)
      }
    }
  }
  return { maybeTick }
}
