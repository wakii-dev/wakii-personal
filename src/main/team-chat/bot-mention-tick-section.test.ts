// Acceptance tests Feature C SF-2 mention router (tick section sau
// routeOwnerMessages) + SF-5 claim per room (multi-instance chặn sớm) — design
// docs/superpowers/specs/2026-11-21-design-feature-c.md §2 + §6.
// Detect REUSE pure parser botGroupMentions (không regex tự chế); kv claim/seen
// thật qua team-chat.db (tmp ORCA_APP_DATA).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { getTeamKv, setTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'
import {
  createBotMentionTickSection,
  type BotMentionHandoffInput,
  type BotMentionTickDeps
} from './bot-mention-tick-section'

type Seat = { seatId: string; botId: string; name: string }

const ROOM = 'orca'
const ROOM_B = 'forge'

const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT_ID = `seat-${NONCE}-scout`
const BOT_ID = `bot-${NONCE}-scout`

function seenKey(room: string): string {
  return `team.chat.bot.seenAt.${room}`
}

function claimKey(room: string): string {
  return `team.chat.bot.claim.${room}`
}

function readKv(key: string): unknown {
  return withTeamDbVal((db: TeamDb) => getTeamKv(db, key), null)
}

// name chỉ để lời gọi đọc rõ ghế nào — kv value luôn là botId (prod seat map).
function seedSeat(room: string, _name = 'Scout'): void {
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

function ownerLine(at: number, channel: string, text: string, from = 'ceo'): string {
  return JSON.stringify({ at, from, role: 'owner', channel, text })
}

function botLine(at: number, channel: string, text: string, from: string): string {
  return JSON.stringify({ at, from, role: 'bot', channel, text })
}

function depsWith(
  seats: Seat[],
  handoff: (input: BotMentionHandoffInput) => Promise<void>,
  claimed = true,
  extra: Partial<BotMentionTickDeps> = {}
): BotMentionTickDeps {
  return { claimed: () => claimed, botSeats: () => seats, handoff, ...extra }
}

const log = (): void => {}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('C SF-2 — mention router tick: tin @bot trong room được hand-off đúng 1 lần', () => {
  it('tin owner @<tên-bot> → handoff đúng seatId/botId/from/text; marker seenAt bump', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async (i) => {
        handoffs.push(i)
      })
    )
    const at = Date.now()
    await section.maybeTick([ownerLine(at, ROOM, '@Scout dò repo xong')], log)

    expect(handoffs).toHaveLength(1)
    expect(handoffs[0]).toMatchObject({
      room: ROOM,
      seatId: SEAT_ID,
      botId: BOT_ID,
      botName: 'Scout',
      from: 'ceo',
      text: '@Scout dò repo xong'
    })
    expect(Number(readKv(seenKey(ROOM)))).toBeGreaterThanOrEqual(at)
  })

  it('tick lại cùng tail → không handoff lần 2 (tin đã route, marker seenAt)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    const tail = [ownerLine(Date.now(), ROOM, '@Scout dò repo lần nữa')]
    await section.maybeTick(tail, log)
    await section.maybeTick(tail, log)
    expect(calls).toBe(1)
  })

  it('tin role bot và tin from = tên bot → 0 handoff (anti-loop 2 lớp)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    const at = Date.now()
    await section.maybeTick(
      [
        botLine(at, ROOM, '@Scout tự gọi tiếp nhé', 'Scout'),
        ownerLine(at + 1, ROOM, '@Scout', 'Scout')
      ],
      log
    )
    expect(calls).toBe(0)
  })

  it('@everyone không gọi bot nào (room team-chat không có @everyone v1)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    await section.maybeTick([ownerLine(Date.now(), ROOM, '@everyone dò hết nhé')], log)
    expect(calls).toBe(0)
  })

  it('tin thường không mention → chỉ advance marker, 0 handoff', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    const at = Date.now()
    await section.maybeTick([ownerLine(at, ROOM, 'họp review 3h chiều')], log)
    expect(calls).toBe(0)
    expect(Number(readKv(seenKey(ROOM)))).toBeGreaterThanOrEqual(at)
  })

  it('mention trong room khác vẫn route — marker seenAt per-room', async () => {
    await seedRooms([{ id: ROOM }, { id: ROOM_B }])
    seedSeat(ROOM, 'Scout')
    seedSeat(ROOM_B, 'Forge')
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotMentionTickSection(
      depsWith(
        [
          { seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' },
          { seatId: `${SEAT_ID}-b`, botId: `${BOT_ID}-b`, name: 'Forge' }
        ],
        async (i) => {
          handoffs.push(i)
        }
      )
    )
    const at = Date.now()
    // Room đã seen (tin cũ ≤ marker) + tin mới ở room khác phải vẫn route.
    await section.maybeTick([ownerLine(at, ROOM, 'không mention')], log)
    await section.maybeTick([ownerLine(at + 1, ROOM_B, '@Forge build giúp')], log)
    expect(handoffs).toHaveLength(1)
    expect(handoffs[0].room).toBe(ROOM_B)
    expect(handoffs[0].botName).toBe('Forge')
  })
})

describe('C SF-5 — claim per room: instance thứ 2 không route, không ghi', () => {
  it('claim giữ bởi instance khác → không handoff, marker không advance', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    withTeamDbVal((db: TeamDb) => {
      setTeamKv(db, claimKey(ROOM), '1700000000000 instance-khac')
      return true
    }, null)
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    const at = Date.now()
    await section.maybeTick([ownerLine(at, ROOM, '@Scout dò repo')], log)
    expect(calls).toBe(0)
    expect(readKv(seenKey(ROOM))).toBeNull()
  })

  it('claim nấu quá hạn (ts cũ 3 phút) → kv bị xoá nhả room, không handoff', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const tsBaPhutTruoc = Date.now() - 3 * 60 * 1000
    withTeamDbVal((db: TeamDb) => {
      setTeamKv(db, claimKey(ROOM), `${tsBaPhutTruoc} instance-chet`)
      return true
    }, null)
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    await section.maybeTick([ownerLine(Date.now(), ROOM, '@Scout dò repo')], log)
    // Self-heal: instance chết giữ claim chỉ chốt room tối đa 2 phút.
    expect(readKv(claimKey(ROOM))).toBeNull()
    expect(calls).toBe(0)
  })

  it('instance giữ claim: claim kv trống lần đầu được nhận, route bình thường', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    await section.maybeTick([ownerLine(Date.now(), ROOM, '@Scout dò repo')], log)
    expect(calls).toBe(1)
    expect(readKv(claimKey(ROOM))).not.toBeNull()
  })

  it('claimed:false (mất captain row) → claim kv bị xoá cho instance sống nhận, 0 handoff', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    withTeamDbVal((db: TeamDb) => {
      setTeamKv(db, claimKey(ROOM), '1700000000000 chinh-minh')
      return true
    }, null)
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    await section.maybeTick([ownerLine(Date.now(), ROOM, '@Scout dò repo')], log)
    // Flip parity HOI-58: mất captain row → thả claim + không route (đọc sống).
    expect(readKv(claimKey(ROOM))).toBeNull()
    expect(calls).toBe(0)
  })
})

describe('Autonomy v2 SLICE 2 — router whitelist sender autonomy (hand-off ticket)', () => {
  function autonomyLine(at: number, channel: string, text: string): string {
    return JSON.stringify({ at, from: 'autonomy', role: 'autonomy', channel, text })
  }

  it('tin hand-off from=autonomy @bot → handoff chạy (whitelist thoát skip role system)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async (i) => {
        handoffs.push(i)
      })
    )
    const at = Date.now()
    await section.maybeTick(
      [autonomyLine(at, ROOM, `@Scout nhiệm vụ HOI-73 id=tick-123 room #orca`)],
      log
    )
    expect(handoffs).toHaveLength(1)
    expect(handoffs[0]).toMatchObject({ from: 'autonomy', botName: 'Scout', room: ROOM })
  })

  it('tin role system từ sender khác (poll tự sinh) → vẫn skip như cũ', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    await section.maybeTick(
      [
        JSON.stringify({
          at: Date.now(),
          from: 'system',
          role: 'system',
          channel: ROOM,
          text: '@Scout nhiệm vụ HOI-73'
        })
      ],
      log
    )
    expect(calls).toBe(0)
  })

  it('reply bot từ tên bot vẫn skip (anti-loop giữ nguyên — autonomy không đổi lớp này)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let calls = 0
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {
        calls += 1
      })
    )
    await section.maybeTick([botLine(Date.now(), ROOM, 'xong @Scout @Warden rồi', 'Scout')], log)
    expect(calls).toBe(0)
  })
})

// ── CAPTAIN-OFFLINE HOLD + ACK 3 nhịp (task_02c095ac1112) ──

function workerLine(at: number, channel: string, text: string, from = 'mason'): string {
  return JSON.stringify({ at, from, role: 'worker', channel, text })
}

function systemTexts(room: string): string[] {
  return withTeamDbVal(
    (db: TeamDb) =>
      db
        .prepare("SELECT payload FROM messages WHERE room = ? AND role = 'system' ORDER BY ts")
        .all(room)
        .map((r) => String(JSON.parse(String(r.payload)).text)),
    [] as string[]
  )
}

describe('CAPTAIN-OFFLINE HOLD — tin owner khi captain offline vào hàng chờ, không gọi bot', () => {
  it('captain offline: owner @bot → 0 handoff + queue kv + tin system chờ', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const handoffs: BotMentionHandoffInput[] = []
    let captainOnline = false
    const section = createBotMentionTickSection(
      depsWith(
        [{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }],
        async (i) => {
          handoffs.push(i)
        },
        true,
        { captainLive: async () => captainOnline }
      )
    )
    const at = Date.now()
    await section.maybeTick([ownerLine(at, ROOM, '@Scout dò repo')], log)
    expect(handoffs).toHaveLength(0)
    expect(readKv(`team.chat.owner.queue.${ROOM}`)).toEqual([
      { at, from: 'ceo', text: '@Scout dò repo' }
    ])
    expect(systemTexts(ROOM).join('\n')).toContain('chờ captain online')
    // marker vẫn advance — tin đã hold không route lặp
    expect(Number(readKv(seenKey(ROOM)))).toBeGreaterThanOrEqual(at)
  })

  it('captain online lại: tick sau flush tin chờ vào room cho captain + xoá queue', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    withTeamDbVal((db: TeamDb) => {
      setTeamKv(db, `team.chat.owner.queue.${ROOM}`, [
        { at: 1, from: 'ceo', text: 'tin chờ A' },
        { at: 2, from: 'ceo', text: 'tin chờ B' }
      ])
      return true
    }, null)
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {}, true, {
        captainLive: async () => true
      })
    )
    await section.maybeTick([ownerLine(Date.now(), ROOM, 'không mention')], log)
    expect(readKv(`team.chat.owner.queue.${ROOM}`)).toEqual([])
    const texts = systemTexts(ROOM).join('\n')
    expect(texts).toContain('tin chờ A')
    expect(texts).toContain('tin chờ B')
    expect(texts).toContain('cho captain')
  })

  it('captain online: owner @bot → handoff như cũ (không hold)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotMentionTickSection(
      depsWith(
        [{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }],
        async (i) => {
          handoffs.push(i)
        },
        true,
        { captainLive: async () => true }
      )
    )
    await section.maybeTick([ownerLine(Date.now(), ROOM, '@Scout dò repo')], log)
    expect(handoffs).toHaveLength(1)
    expect(readKv(`team.chat.owner.queue.${ROOM}`)).toBeNull()
  })

  it('tin worker @bot khi captain offline → vẫn handoff (route như cũ)', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotMentionTickSection(
      depsWith(
        [{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }],
        async (i) => {
          handoffs.push(i)
        },
        true,
        { captainLive: async () => false }
      )
    )
    await section.maybeTick([workerLine(Date.now(), ROOM, '@Scout kiểm ticket')], log)
    expect(handoffs).toHaveLength(1)
    expect(readKv(`team.chat.owner.queue.${ROOM}`)).toBeNull()
  })
})

describe('ACK 3 nhịp — router enforce bot ACK trong 2’', () => {
  it('bot không nhắn gì quá 2’ sau invoke → system ⚠ chưa ACK + pending xoá', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    const handoffs: BotMentionHandoffInput[] = []
    let t = Date.now()
    const section = createBotMentionTickSection(
      depsWith(
        [{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }],
        async (i) => {
          handoffs.push(i)
        },
        true,
        { now: () => t, lastMessageAt: async () => 0 }
      )
    )
    await section.maybeTick([workerLine(t, ROOM, '@Scout nhiệm vụ kiểm bot')], log)
    expect(handoffs).toHaveLength(1)
    expect(readKv(`team.chat.bot.ackPending.${ROOM}`)).toEqual({ Scout: t })
    t += 3 * 60 * 1000
    await section.maybeTick([workerLine(t, ROOM, 'tick thường, không mention')], log)
    expect(systemTexts(ROOM).join('\n')).toContain('⚠ @Scout chưa ACK — kiểm bot')
    expect(readKv(`team.chat.bot.ackPending.${ROOM}`)).toEqual({})
  })

  it('bot ACK (tin sender=tên bot sau invoke) → không warn, pending xoá', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let t = Date.now()
    const ackTimes: { room: string; sender: string; since: number }[] = []
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {}, true, {
        now: () => t,
        lastMessageAt: (room, sender, since) => {
          ackTimes.push({ room, sender, since })
          return since + 1 // bot nhắn ngay sau invoke
        }
      })
    )
    await section.maybeTick([workerLine(t, ROOM, '@Scout nhiệm vụ')], log)
    t += 3 * 60 * 1000
    await section.maybeTick([workerLine(t, ROOM, 'tick thường')], log)
    expect(systemTexts(ROOM).join('\n')).not.toContain('chưa ACK')
    expect(readKv(`team.chat.bot.ackPending.${ROOM}`)).toEqual({})
    expect(ackTimes[0]).toMatchObject({ room: ROOM, sender: 'Scout' })
  })

  it('chưa đủ 2’ sau invoke → chưa warn, pending giữ nguyên', async () => {
    await seedRooms([{ id: ROOM }])
    seedSeat(ROOM, 'Scout')
    let t = Date.now()
    const section = createBotMentionTickSection(
      depsWith([{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }], async () => {}, true, {
        now: () => t,
        lastMessageAt: async () => 0
      })
    )
    await section.maybeTick([workerLine(t, ROOM, '@Scout nhiệm vụ')], log)
    t += 60 * 1000
    await section.maybeTick([workerLine(t, ROOM, 'tick thường')], log)
    expect(systemTexts(ROOM).join('\n')).not.toContain('chưa ACK')
    expect(readKv(`team.chat.bot.ackPending.${ROOM}`)).toEqual({ Scout: t - 60 * 1000 })
  })
})

// Bug 29/11 — claimed gate phải nhận ROOM (liveness fallback captain session
// kiểm đúng room, không giả room nào cũng claim theo row khác).
describe('claimed per room — gate nhận room arg', () => {
  it('claimed(orca) true, claimed(forge) false → route orca, forge thả claim 0 handoff', async () => {
    await seedRooms([{ id: ROOM }, { id: ROOM_B }])
    seedSeat(ROOM, 'Scout')
    const seenRooms: string[] = []
    const handoffs: BotMentionHandoffInput[] = []
    const section = createBotMentionTickSection({
      claimed: (room) => {
        seenRooms.push(room)
        return room === ROOM
      },
      botSeats: () => [{ seatId: SEAT_ID, botId: BOT_ID, name: 'Scout' }],
      handoff: async (i) => {
        handoffs.push(i)
      }
    })
    const at = Date.now()
    await section.maybeTick(
      [ownerLine(at, ROOM, '@Scout dò repo'), ownerLine(at + 1, ROOM_B, '@Scout dò forge')],
      log
    )
    expect(seenRooms).toEqual(expect.arrayContaining([ROOM, ROOM_B]))
    expect(handoffs).toHaveLength(1)
    expect(handoffs[0]).toMatchObject({ room: ROOM, botName: 'Scout' })
    // Forge mất claim → kv claim bị thả (HOI-58 parity giữ nguyên per room).
    expect(readKv(claimKey(ROOM_B))).toBeNull()
  })
})
