// Acceptance tests HOI-73 — bot chủ động poll open items room. Section thuần
// chạy sau mention router: tin Wakii (owner) chưa ai phản hồi / chip [HỎI]
// hoặc BLOCKED chưa được trả lời → hand-off ghế bot đầu tiên; rate-limit kv
// pollAt 10' + marker pollDoneAt chống re-poll; skip tin mention đã route;
// claim per room reuse mention router (instance khác giữ claim → 0 handoff).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { getTeamKv, setTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'
import {
  BOT_POLL_AT_PREFIX,
  BOT_POLL_DONE_PREFIX,
  createBotOpenItemsPollSection,
  oldestOpenItem,
  parseTailLine
} from './bot-open-items-poll-section'
import {
  createBotMentionTickSection,
  routedMentionKeys,
  type BotMentionHandoffInput
} from './bot-mention-tick-section'

type Seat = { seatId: string; botId: string; name: string }

const ROOM = 'orca'
const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT_ID = `seat-${NONCE}-scout`
const BOT_ID = `bot-${NONCE}-scout`

const SEAT: Seat = { seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }

function readKv(key: string): unknown {
  return withTeamDbVal((db: TeamDb) => getTeamKv(db, key), null)
}

function seedSeat(room: string): void {
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `team.chat.botseat.${room}.${SEAT_ID}`, BOT_ID)
    return true
  }, null)
}

async function seedRooms(specs: { id: string }[]): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db: TeamDb) => {
    for (const s of specs) {
      teamDb.upsertRoom(db, { id: s.id, worktree: `/tmp/wt/${s.id}`, status: 'open' })
    }
  })
}

function line(at: number, role: string, text: string, from: string, channel = ROOM): string {
  return JSON.stringify({ at, from, role, channel, text })
}

function depsWith(
  seats: Seat[],
  handoffs: BotMentionHandoffInput[],
  opts: { claimed?: boolean; now?: () => number; pollIntervalMs?: number } = {}
): Parameters<typeof createBotOpenItemsPollSection>[0] {
  return {
    claimed: () => opts.claimed ?? true,
    botSeats: () => seats,
    handoff: async (i) => {
      handoffs.push(i)
    },
    pollIntervalMs: opts.pollIntervalMs,
    now: opts.now
  }
}

const log = (): void => {}

// DB kv dùng chung cả file — xoá marker poll của room trước mỗi test section
// (test trước có thể đã ghi pollAt/pollDoneAt trên cùng room).
function clearPollKv(room: string): void {
  withTeamDbVal((db: TeamDb) => {
    db.prepare('DELETE FROM kv WHERE key = ? OR key = ?').run(
      `${BOT_POLL_AT_PREFIX}${room}`,
      `${BOT_POLL_DONE_PREFIX}${room}`
    )
    return true
  }, null)
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('HOI-73 — oldestOpenItem (pure detect)', () => {
  it('tin owner chưa có reply captain/worker/bot sau đó → open item', () => {
    const at = Date.now()
    const item = oldestOpenItem(
      [parseTailLine(line(at, 'owner', 'bạn đã fix chưa', 'ceo'))!],
      ROOM,
      new Set()
    )
    expect(item?.role).toBe('owner')
  })
  it('tin owner có captain ACK sau → không phải open item', () => {
    const at = Date.now()
    expect(
      oldestOpenItem(
        [
          parseTailLine(line(at, 'owner', 'bạn đã fix chưa', 'ceo'))!,
          parseTailLine(line(at + 1, 'captain', '📡 ACK', 'captain'))!
        ],
        ROOM,
        new Set()
      )
    ).toBeNull()
  })
  it('tin owner có bot reply sau → không phải open item (chống re-poll tin bot chủ động nhận)', () => {
    const at = Date.now()
    expect(
      oldestOpenItem(
        [
          parseTailLine(line(at, 'owner', 'cần giúp với', 'ceo'))!,
          parseTailLine(line(at + 1, 'bot', 'mình xem ngay', 'Scout'))!
        ],
        ROOM,
        new Set(['scout'])
      )
    ).toBeNull()
  })
  it('chip [HỎI]/BLOCKED chưa được captain/owner/bot trả lời → open item', () => {
    const at = Date.now()
    const item = oldestOpenItem(
      [
        parseTailLine(line(at, 'worker', '[HỎI] chọn hướng A hay B?', 'scout'))!,
        parseTailLine(line(at + 1, 'worker', 'khác', 'khác'))!
      ],
      ROOM,
      new Set()
    )
    expect(item?.text).toContain('[HỎI]')
  })
  it('tin role bot/system + from tên bot không tính là item (anti-loop)', () => {
    const at = Date.now()
    expect(
      oldestOpenItem(
        [
          parseTailLine(line(at, 'bot', 'DONE xong rồi', 'Scout'))!,
          parseTailLine(line(at + 1, 'system', '🔄 poll', 'system'))!
        ],
        ROOM,
        new Set(['scout'])
      )
    ).toBeNull()
  })
  it('chỉ tính tin trong room chỉ định', () => {
    const at = Date.now()
    expect(
      oldestOpenItem(
        [parseTailLine(line(at, 'owner', 'tin room khác', 'ceo', 'forge'))!],
        ROOM,
        new Set()
      )
    ).toBeNull()
  })
  it('minAt: tin ≤ marker đã poll bị bỏ qua, tin mới hơn vẫn nhặt', () => {
    const t1 = 1_000_000
    const item = oldestOpenItem(
      [
        parseTailLine(line(t1, 'owner', 'tin A', 'ceo'))!,
        parseTailLine(line(t1 + 1, 'owner', 'tin B', 'ceo'))!
      ],
      ROOM,
      new Set(),
      t1
    )
    expect(item?.text).toBe('tin B')
  })
  it('routedKeys: tin cũ nhất đã route → skip trong loop, nhặt item mới hơn (chống starvation)', () => {
    const t1 = 1_000_000
    const item = oldestOpenItem(
      [
        parseTailLine(line(t1, 'owner', 'tin A routed', 'ceo'))!,
        parseTailLine(line(t1 + 1, 'owner', 'tin B', 'ceo'))!
      ],
      ROOM,
      new Set(),
      0,
      new Set([`${ROOM}:${t1}`])
    )
    expect(item?.text).toBe('tin B')
  })
})

describe('HOI-73 — poll tick section: room có open item → hand-off chủ động', () => {
  it('tin owner unack → handoff ghế đầu, text poll + from đúng; marker ghi kv', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotOpenItemsPollSection(depsWith([SEAT], handoffs))
    const at = Date.now()
    await section.maybeTick([line(at, 'owner', 'bạn đã fix autonomy chưa', 'ceo')], log)
    expect(handoffs).toHaveLength(1)
    expect(handoffs[0]).toMatchObject({
      room: ROOM,
      seatId: SEAT_ID,
      botId: BOT_ID,
      botName: 'Scout',
      from: 'ceo'
    })
    expect(handoffs[0].text).toContain('[poll open-items]')
    expect(handoffs[0].text).toContain('bạn đã fix autonomy chưa')
    expect(Number(readKv(`${BOT_POLL_DONE_PREFIX}${ROOM}`))).toBeGreaterThanOrEqual(at)
    expect(Number(readKv(`${BOT_POLL_AT_PREFIX}${ROOM}`))).toBeGreaterThan(0)
  })

  it('room sạch (owner đã có captain ACK) → 0 handoff, 0 marker', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotOpenItemsPollSection(depsWith([SEAT], handoffs))
    await section.maybeTick(
      [
        line(Date.now(), 'owner', 'xin chào', 'ceo'),
        line(Date.now() + 1, 'captain', 'ACK', 'captain')
      ],
      log
    )
    expect(handoffs).toHaveLength(0)
    expect(readKv(`${BOT_POLL_DONE_PREFIX}${ROOM}`)).toBeNull()
  })

  it('tin mention router đã route (routedMentionKeys) → poll skip, không double handoff', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotOpenItemsPollSection(depsWith([SEAT], handoffs))
    const at = Date.now()
    routedMentionKeys.add(`${ROOM}:${at}`)
    try {
      await section.maybeTick([line(at, 'owner', '@Scout dò repo', 'ceo')], log)
    } finally {
      routedMentionKeys.delete(`${ROOM}:${at}`)
    }
    expect(handoffs).toHaveLength(0)
  })

  it('rate-limit: tick lại trong interval → không handoff lần 2; hết interval + tin mới → handoff', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    const handoffs: BotMentionHandoffInput[] = []
    let nowMs = 1_000_000
    const section = createBotOpenItemsPollSection(depsWith([SEAT], handoffs, { now: () => nowMs }))
    const t1 = nowMs
    await section.maybeTick([line(t1, 'owner', 'tin A', 'ceo')], log)
    expect(handoffs).toHaveLength(1)
    await section.maybeTick(
      [line(t1, 'owner', 'tin A', 'ceo'), line(t1 + 1, 'owner', 'tin B', 'ceo')],
      log
    )
    expect(handoffs).toHaveLength(1) // trong interval 10'
    nowMs += 10 * 60 * 1000 + 1
    await section.maybeTick(
      [line(t1, 'owner', 'tin A', 'ceo'), line(t1 + 1, 'owner', 'tin B', 'ceo')],
      log
    )
    expect(handoffs).toHaveLength(2) // tin A đã done-marker, tin B mới được poll
    expect(handoffs[1].text).toContain('tin B')
  })

  it('handoff fail → done-marker KHÔNG ghi (retry sau interval), pollAt vẫn chặn storm', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    const section = createBotOpenItemsPollSection({
      claimed: () => true,
      botSeats: () => [SEAT],
      handoff: async () => {
        throw new Error('emit hỏng')
      }
    })
    await section.maybeTick([line(Date.now(), 'owner', 'cần giúp', 'ceo')], log)
    expect(readKv(`${BOT_POLL_DONE_PREFIX}${ROOM}`)).toBeNull()
    expect(Number(readKv(`${BOT_POLL_AT_PREFIX}${ROOM}`))).toBeGreaterThan(0)
  })

  it('không ghế bot → 0 handoff, 0 marker (room vào ghế sau không re-poll tin cũ)', async () => {
    await seedRooms([{ id: ROOM }])
    clearPollKv(ROOM)
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotOpenItemsPollSection(depsWith([], handoffs))
    await section.maybeTick([line(Date.now(), 'owner', 'ai đó giúp tôi', 'ceo')], log)
    expect(handoffs).toHaveLength(0)
    expect(readKv(`${BOT_POLL_DONE_PREFIX}${ROOM}`)).toBeNull()
  })

  it('claim giữ bởi instance khác → 0 handoff, 0 marker', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    withTeamDbVal((db: TeamDb) => {
      setTeamKv(db, `team.chat.bot.claim.${ROOM}`, '1700000000000 instance-khac')
      return true
    }, null)
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotOpenItemsPollSection(depsWith([SEAT], handoffs))
    await section.maybeTick([line(Date.now(), 'owner', 'cần giúp', 'ceo')], log)
    expect(handoffs).toHaveLength(0)
    expect(readKv(`${BOT_POLL_DONE_PREFIX}${ROOM}`)).toBeNull()
  })

  it('mention router route tin → kv marker pollDoneAt ghi vĩnh viễn (chết instance vẫn không re-poll)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    const at = Date.now()
    const mentionSection = createBotMentionTickSection({
      claimed: () => true,
      botSeats: () => [{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }],
      handoff: async () => {}
    })
    await mentionSection.maybeTick([line(at, 'owner', '@Scout dò repo', 'ceo')], log)
    // marker kv đã ghi bởi rememberRouted — poll dù routingMentionKeys rỗng
    // (mô phỏng restart/evict) cũng không nhặt lại tin đã route
    routedMentionKeys.clear()
    // dọn kv dùng chung (claim/seen của mention router) — test sau assert null
    withTeamDbVal((db: TeamDb) => {
      db.prepare('DELETE FROM kv WHERE key LIKE ? OR key LIKE ?').run(
        `team.chat.bot.claim.${ROOM}`,
        `team.chat.bot.seenAt.${ROOM}`
      )
      return true
    }, null)
    const handoffs: BotMentionHandoffInput[] = []
    const pollSection = createBotOpenItemsPollSection(depsWith([SEAT], handoffs))
    await pollSection.maybeTick([line(at, 'owner', '@Scout dò repo', 'ceo')], log)
    expect(handoffs).toHaveLength(0)
    expect(Number(readKv(`${BOT_POLL_DONE_PREFIX}${ROOM}`))).toBeGreaterThanOrEqual(at)
  })

  it('claimed:false (mất captain row) → 0 handoff, không đụng claim của mention router', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM)
    clearPollKv(ROOM)
    // test trước có thể đã ghi claim (mention router / poll claimRoom) — clear
    // để assert "không đụng claim" độc lập thứ tự test
    withTeamDbVal((db: TeamDb) => {
      db.prepare('DELETE FROM kv WHERE key = ?').run(`team.chat.bot.claim.${ROOM}`)
      return true
    }, null)
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotOpenItemsPollSection(depsWith([SEAT], handoffs, { claimed: false }))
    await section.maybeTick([line(Date.now(), 'owner', 'cần giúp', 'ceo')], log)
    expect(handoffs).toHaveLength(0)
    expect(readKv(`team.chat.bot.claim.${ROOM}`)).toBeNull()
  })
})
