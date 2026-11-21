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
import { getTeamKv, withTeamDbVal } from './lib/team-db.mjs'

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
})
