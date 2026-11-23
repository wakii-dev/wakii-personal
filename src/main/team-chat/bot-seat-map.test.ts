// Acceptance tests RED cho Feature C SF-1 (ghế bot = ALIAS — con trỏ kv vào bot
// Bots, KHÔNG home team-chat thứ 2) — design
// docs/superpowers/specs/2026-11-21-design-feature-c.md §1.
// Module impl chưa tồn tại → RED "Cannot find module './bot-seat-map'" là RED
// ĐÚNG (thiếu implementation, không phải infra).
// Intentionally RED until SF-1 lands — file trong PENDING_FEATURE_C_SF_TESTS.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { getTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'

const ROOM = 'orca'
const OTHER_ROOM = 'forge'
const BOT_ID = 'bot-scout-1'

function seatMapKv(room: string, seatId: string): string {
  return `team.chat.botseat.${room}.${seatId}`
}

function homesRoot(): string {
  return join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes')
}

function readKv(key: string): unknown {
  return withTeamDbVal((db) => getTeamKv(db, key), null)
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('C SF-1 — ghế bot là con trỏ kv vào bot Bots, không home team-chat', () => {
  it('thêm ghế bot: kv team.chat.botseat.<room>.<seatId> = botId, đọc ngược đúng botId', async () => {
    const seats = await import('./bot-seat-map')
    const seatId = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatId, BOT_ID)

    expect(readKv(seatMapKv(ROOM, seatId))).toBe(BOT_ID)
    expect(seats.getBotSeatBotId(ROOM, seatId)).toBe(BOT_ID)
    expect(seats.getBotSeatBotId(ROOM, createNonSecureContextUuid())).toBeNull()
  })

  it('seatId mint bằng createNonSecureContextUuid: uuid v4 hợp lệ dùng làm key', async () => {
    const seats = await import('./bot-seat-map')
    const a = createNonSecureContextUuid()
    const b = createNonSecureContextUuid()
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a).not.toBe(b)
    seats.setBotSeat(ROOM, a, BOT_ID)
    expect(seats.getBotSeatBotId(ROOM, a)).toBe(BOT_ID)
  })

  it('list ghế bot của room: đủ ghế đã thêm, ghế room khác không lẫn vào', async () => {
    const seats = await import('./bot-seat-map')
    const seatA = createNonSecureContextUuid()
    const seatB = createNonSecureContextUuid()
    const seatOther = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatA, BOT_ID)
    seats.setBotSeat(ROOM, seatB, 'bot-forge-2')
    seats.setBotSeat(OTHER_ROOM, seatOther, 'bot-other-3')

    const listed = seats.listBotSeats(ROOM)
    expect(listed).toContainEqual({ seatId: seatA, botId: BOT_ID })
    expect(listed).toContainEqual({ seatId: seatB, botId: 'bot-forge-2' })
    expect(listed.some((s: { seatId: string }) => s.seatId === seatOther)).toBe(false)
    expect(seats.listBotSeats(OTHER_ROOM)).toEqual([{ seatId: seatOther, botId: 'bot-other-3' }])
  })

  it('gỡ ghế bot: kv xoá sạch — bot nguyên vẹn, gỡ lần 2 báo không còn', async () => {
    const seats = await import('./bot-seat-map')
    const seatId = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatId, BOT_ID)

    expect(seats.removeBotSeat(ROOM, seatId)).toBe(true)
    expect(readKv(seatMapKv(ROOM, seatId))).toBeNull()
    expect(seats.getBotSeatBotId(ROOM, seatId)).toBeNull()
    // Bot không mất: gỡ ghế không đụng file nào (không có home team-chat để xoá).
    expect(seats.removeBotSeat(ROOM, seatId)).toBe(false)
  })

  it('ghế bot KHÔNG sinh home team-chat (homes/<seatId> không tồn tại sau khi thêm)', async () => {
    const seats = await import('./bot-seat-map')
    const seatId = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatId, BOT_ID)

    // Khác ghế worker (B sinh homes/<seat>/SOUL.md): ghế bot chỉ là con trỏ —
    // SOUL/MEMORY 1 nguồn sự thật ở Bots (design §7 trade-off 8).
    expect(existsSync(join(homesRoot(), seatId))).toBe(false)
  })

  it('GH#233 — listBotSeats với kv raw (không JSON-quote) trả đủ ghế: raw string dùng làm botId, không chết ghế', async () => {
    const seats = await import('./bot-seat-map')
    const rawSeats = ['seat-1', 'seat-2', 'seat-3', 'seat-4', 'seat-5', 'seat-6']
    const rawBotIds = [
      'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      '9f86d081-884c-4d1e-b3d8-8f96e3d6c9a1',
      'c2324a2b-11de-4f3a-9f3c-2b6a8d1e7f02',
      '5b3f8d2e-77aa-4c11-901e-4c8d2f0a6b33',
      'e1a9c4d5-22bb-4e02-8f76-6d9c3b1a5f44',
      '7d2e6f8a-33cc-4b13-a987-8e0f4c2d7a55'
    ]
    withTeamDbVal((db: TeamDb) => {
      const ins = db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      rawSeats.forEach((seatId, i) => ins.run(seatMapKv(ROOM, seatId), rawBotIds[i], Date.now()))
      return true
    }, false)
    // 1 ghế ghi chuẩn JSON cùng room — không bị raw giật
    seats.setBotSeat(ROOM, 'seat-json', BOT_ID)

    const listed = seats.listBotSeats(ROOM)
    expect(listed).toHaveLength(7)
    rawSeats.forEach((seatId, i) => {
      expect(listed).toContainEqual({ seatId, botId: rawBotIds[i] })
    })
    expect(listed).toContainEqual({ seatId: 'seat-json', botId: BOT_ID })
  })

  it('GH#233 — value raw rỗng/khoảng trắng vẫn bỏ qua (không nổ ghế rác)', async () => {
    const seats = await import('./bot-seat-map')
    seats.setBotSeat(ROOM, 'seat-good', BOT_ID)
    withTeamDbVal((db: TeamDb) => {
      const ins = db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      ins.run(seatMapKv(ROOM, 'seat-empty'), '', Date.now())
      ins.run(seatMapKv(ROOM, 'seat-blank'), '   ', Date.now())
      return true
    }, false)

    const listed = seats.listBotSeats(ROOM)
    expect(listed).toEqual([{ seatId: 'seat-good', botId: BOT_ID }])
  })
})

// Seat-heal SLICE A — primitive seat-map toàn cục cho reconcile/heal ghế bot khi
// catalog bots đổi (xoá / seed tái tạo trùng tên uid mới) — task_eb6029dc1736.
describe('Seat-heal SLICE A — primitive seat-map toàn cục', () => {
  it('listAllBotSeats: mọi ghế mọi room {room,seatId,botId} — key rác bỏ qua, không chết list', async () => {
    const seats = await import('./bot-seat-map')
    const seatA = createNonSecureContextUuid()
    const seatB = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatA, BOT_ID)
    seats.setBotSeat(OTHER_ROOM, seatB, 'bot-forge-2')
    // kv rác cùng prefix: value không phải JSON — list bỏ qua, không nổ
    withTeamDbVal((db: TeamDb) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        `${seatMapKv(ROOM, 'garbage-seat')}`,
        'not-json',
        Date.now()
      )
      return true
    }, false)

    const all = seats.listAllBotSeats()
    expect(all).toContainEqual({ room: ROOM, seatId: seatA, botId: BOT_ID })
    expect(all).toContainEqual({ room: OTHER_ROOM, seatId: seatB, botId: 'bot-forge-2' })
    expect(all.filter((s: { seatId: string }) => s.seatId === 'garbage-seat')).toEqual([])
  })

  it('rePointBotSeat: ghi đè uid cũ bằng uid mới, idempotent — gọi 2 lần vẫn đúng 1 row kv', async () => {
    const seats = await import('./bot-seat-map')
    const seatId = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatId, 'bot-old-uid')
    seats.rePointBotSeat(ROOM, seatId, 'bot-new-uid')
    seats.rePointBotSeat(ROOM, seatId, 'bot-new-uid')

    expect(seats.getBotSeatBotId(ROOM, seatId)).toBe('bot-new-uid')
    const row = withTeamDbVal(
      (db: TeamDb) =>
        db.prepare('SELECT COUNT(*) AS n FROM kv WHERE key = ?').get(seatMapKv(ROOM, seatId)) as {
          n: number
        },
      { n: 0 }
    )
    expect(row.n).toBe(1)
  })

  it('removeBotSeatsByBot: xoá ghế bot ở MỌI room, trả số ghế đã xoá; bot khác nguyên vẹn; lần 2 trả 0', async () => {
    const seats = await import('./bot-seat-map')
    const seatR1 = createNonSecureContextUuid()
    const seatR2 = createNonSecureContextUuid()
    const seatY = createNonSecureContextUuid()
    seats.setBotSeat(ROOM, seatR1, 'bot-gone-x')
    seats.setBotSeat(OTHER_ROOM, seatR2, 'bot-gone-x')
    seats.setBotSeat(ROOM, seatY, 'bot-stay-y')

    expect(seats.removeBotSeatsByBot('bot-gone-x')).toBe(2)
    expect(seats.getBotSeatBotId(ROOM, seatR1)).toBeNull()
    expect(seats.getBotSeatBotId(OTHER_ROOM, seatR2)).toBeNull()
    expect(seats.getBotSeatBotId(ROOM, seatY)).toBe('bot-stay-y')
    expect(seats.removeBotSeatsByBot('bot-gone-x')).toBe(0)
  })
})
