// Acceptance tests RED cho Seat-heal SLICE C — reconcile-on-write ghế bot khi
// catalog bots đổi (xoá bot / seed tái tạo trùng tên uid mới) —
// task_eb6029dc1736. Impl bot-seat-reconcile.ts chưa tồn tại → RED
// 'Cannot find module' là RED ĐÚNG (thiếu implementation, không phải infra).
// reconcileBotSeats(current, { previous }) — current = catalog bots sau ghi,
// previous = snapshot catalog lần gọi trước (listener wiring giữ ở impl);
// previous cho biết tên của uid đã chết để heal trùng tên.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { setTeamKv, withTeamDbVal, type TeamDb } from './lib/team-db.mjs'

const ROOMS = ['r-heal-1', 'r-heal-2', 'r-heal-3']

function seedSeat(room: string, seatId: string, botId: string): void {
  withTeamDbVal((db: TeamDb) => {
    setTeamKv(db, `team.chat.botseat.${room}.${seatId}`, botId)
    return true
  }, null)
}

async function seedRooms(): Promise<void> {
  const teamDb = await import('./lib/team-db.mjs')
  teamDb.withTeamDb((db: TeamDb) => {
    for (const r of ROOMS) {
      teamDb.upsertRoom(db, { id: r, worktree: `/tmp/wt/${r}`, status: 'open' })
    }
  })
}

async function systemTexts(): Promise<string[]> {
  const teamDb = await import('./lib/team-db.mjs')
  return teamDb.withTeamDbVal(
    (db: TeamDb) =>
      (
        db.prepare("SELECT payload FROM messages WHERE role = 'system' ORDER BY ts").all() as {
          payload: string
        }[]
      ).map((m) => {
        try {
          return String((JSON.parse(m.payload) as { text?: unknown }).text ?? '')
        } catch {
          return m.payload
        }
      }),
    [] as string[]
  )
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('Seat-heal SLICE C — reconcile-on-write: catalog bots đổi → ghế tự sắp lại', () => {
  it('bot bị xoá: ghế của bot mất ở mọi room + đúng 1 tin system (dedupe theo bot); reconcile lại không tin thừa', async () => {
    await seedRooms()
    const { reconcileBotSeats } = await import('./bot-seat-reconcile')
    const { getBotSeatBotId } = await import('./bot-seat-map')
    // 6 bot có ghế trải 3 room; 'Bot Đã Xoá' bị xoá khỏi catalog hiện tại
    const previous = [
      { id: 'b1', name: 'Alpha' },
      { id: 'b2', name: 'Bravo' },
      { id: 'b3', name: 'Charlie' },
      { id: 'b4', name: 'Delta' },
      { id: 'b5', name: 'Echo' },
      { id: 'b6-dead', name: 'Bot Đã Xoá' }
    ]
    seedSeat(ROOMS[0], 'seat-1', 'b1')
    seedSeat(ROOMS[0], 'seat-2', 'b2')
    seedSeat(ROOMS[1], 'seat-3', 'b3')
    seedSeat(ROOMS[1], 'seat-4', 'b4')
    seedSeat(ROOMS[2], 'seat-5', 'b5')
    seedSeat(ROOMS[0], 'seat-6', 'b6-dead')
    seedSeat(ROOMS[2], 'seat-7', 'b6-dead')
    const current = previous.filter((b) => b.id !== 'b6-dead')

    await reconcileBotSeats(current, { previous })

    // Ghế bot xoá mất ở mọi room; ghế bot sống nguyên vẹn
    expect(getBotSeatBotId(ROOMS[0], 'seat-6')).toBeNull()
    expect(getBotSeatBotId(ROOMS[2], 'seat-7')).toBeNull()
    expect(getBotSeatBotId(ROOMS[0], 'seat-1')).toBe('b1')
    expect(getBotSeatBotId(ROOMS[2], 'seat-5')).toBe('b5')
    // Đúng 1 tin system cho bot bị xoá (⚠️) — dedupe theo bot, không spam theo seat
    const texts = await systemTexts()
    const removedNotes = texts.filter((t) => t.includes('Bot Đã Xoá'))
    expect(removedNotes).toHaveLength(1)
    expect(removedNotes[0].includes('⚠️')).toBe(true)

    // Reconcile lại cùng catalog: ghế đã sạch → không tin thừa
    await reconcileBotSeats(current, { previous })
    expect((await systemTexts()).filter((t) => t.includes('Bot Đã Xoá'))).toHaveLength(1)
  })

  it('seed tái tạo trùng tên uid mới: ghế trỏ UID MỚI, uid cũ không còn', async () => {
    await seedRooms()
    const { reconcileBotSeats } = await import('./bot-seat-reconcile')
    const { getBotSeatBotId } = await import('./bot-seat-map')
    const previous = [{ id: 'bot-old-uid', name: 'Scout' }]
    const current = [{ id: 'bot-new-uid', name: 'Scout' }]
    seedSeat(ROOMS[1], 'seat-scout', 'bot-old-uid')

    await reconcileBotSeats(current, { previous })

    expect(getBotSeatBotId(ROOMS[1], 'seat-scout')).toBe('bot-new-uid')
  })
})
