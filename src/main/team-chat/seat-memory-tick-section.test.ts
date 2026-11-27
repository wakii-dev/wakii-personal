// Acceptance tests RED cho Feature B SF-4 (tick hook: processQueue + tidy, throttle 7')
// — design docs/superpowers/specs/2026-11-21-design-feature-b.md mục 2.2/2.3.
// Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST static import).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { addBotMemoryFact } from '../../shared/bot-memory-lines'
import { enqueueSeatMemoryLesson, seatMemoryTidyKey } from './seat-memory-host'
import { createSeatMemoryTickSection, type SeatMemoryTickState } from './seat-memory-tick-section'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'

// Nonce per import — file chạy nhiều vitest project chung worker, tránh nhiễm folder run trước.
const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT = `seat-tick-warden-${NONCE}`
const SEAT_TIDY = `seat-tick-tidy-${NONCE}`
const SEAT_RO = `seat-tick-ro-${NONCE}`
const ROOM = 'orca' // HOI-84: lesson room 'orca' → MEMORY ghi vào file room

function seatFolder(seatId: string = SEAT): string {
  return join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes', seatId)
}

function memoryPath(seatId: string = SEAT): string {
  return join(seatFolder(seatId), ROOM, 'MEMORY.md')
}

function legacyMemoryPath(seatId: string = SEAT): string {
  return join(seatFolder(seatId), 'MEMORY.md')
}

function memoryText(seatId: string = SEAT): string {
  return readFileSync(memoryPath(seatId), 'utf8')
}

function seedHome(seatId: string = SEAT): void {
  rmSync(join(seatFolder(seatId), ROOM), { recursive: true, force: true }) // SEAT cố định dùng chung test
  mkdirSync(seatFolder(seatId), { recursive: true })
  writeFileSync(join(seatFolder(seatId), 'SOUL.md'), 'soul ghế', 'utf8')
  writeFileSync(
    join(seatFolder(seatId), 'MEMORY.md'),
    '# Memory\n\nOne line per fact, newest first\n',
    'utf8'
  )
  writeFileSync(
    join(seatFolder(seatId), 'seat.json'),
    JSON.stringify({ id: seatId, name: 'tick', kind: 'worker' }),
    'utf8'
  )
}

function markTidy(seatId: string): void {
  withTeamDbVal((db) => {
    setTeamKv(db, seatMemoryTidyKey(seatId), '1')
    return true
  }, null)
}

function readMark(seatId: string): unknown {
  return withTeamDbVal((db) => getTeamKv(db, seatMemoryTidyKey(seatId)), null)
}

const log = (): void => {}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('SF-4 tick hook — seat memory mỗi 7 phút (processQueue + tidy)', () => {
  it('tick đầu: queue lesson được host ghi vào MEMORY; state.lastSeatMemoryAt bump', async () => {
    seedHome()
    enqueueSeatMemoryLesson(SEAT, { lesson: 'tick hook nhặt lesson', room: 'orca' })
    const section = createSeatMemoryTickSection({ claimed: () => true })
    const state: SeatMemoryTickState = { lastSeatMemoryAt: 0 }
    await section.maybeTick(state, log)

    expect(memoryText()).toContain('tick hook nhặt lesson')
    expect(state.lastSeatMemoryAt).toBeGreaterThan(0)
  })

  it('throttle 7 phút: tick ngay sau đó KHÔNG xử lý queue mới', async () => {
    seedHome()
    const section = createSeatMemoryTickSection({ claimed: () => true })
    const state: SeatMemoryTickState = { lastSeatMemoryAt: 0 }
    await section.maybeTick(state, log)
    const freshAt = Date.now()
    state.lastSeatMemoryAt = freshAt

    enqueueSeatMemoryLesson(SEAT, { lesson: 'lesson chờ tick sau', room: 'orca' })
    await section.maybeTick(state, log)
    expect(existsSync(memoryPath())).toBe(false) // throttle — room file chưa được tạo
    expect(state.lastSeatMemoryAt).toBe(freshAt)
  })

  it('tick thấy mark tidy (legacy cấp ghế) → tidyNow legacy chạy: mark xoá, 20 dòng cũ gom', async () => {
    seedHome(SEAT_TIDY)
    let text = readFileSync(legacyMemoryPath(SEAT_TIDY), 'utf8')
    for (let i = 0; i < 30; i += 1) {
      text = addBotMemoryFact(text, `fact-${i}`, '2026-11-20')
    }
    writeFileSync(legacyMemoryPath(SEAT_TIDY), text, 'utf8')
    markTidy(SEAT_TIDY)
    const section = createSeatMemoryTickSection({ claimed: () => true })
    const state: SeatMemoryTickState = { lastSeatMemoryAt: 0 }
    await section.maybeTick(state, log)

    expect(readMark(SEAT_TIDY)).toBeNull()
    expect((readFileSync(legacyMemoryPath(SEAT_TIDY), 'utf8').match(/^- /gm) ?? []).length).toBe(10)
  })

  it('tick thấy mark tidy room → tidyNow room chạy đúng file room', async () => {
    seedHome()
    mkdirSync(join(seatFolder(), ROOM), { recursive: true })
    let text = readFileSync(legacyMemoryPath(), 'utf8')
    for (let i = 0; i < 30; i += 1) {
      text = addBotMemoryFact(text, `rfact-${i}`, '2026-11-20')
    }
    writeFileSync(memoryPath(), text, 'utf8')
    withTeamDbVal((db) => {
      setTeamKv(db, seatMemoryTidyKey(SEAT, ROOM), '1')
      return true
    }, null)
    const section = createSeatMemoryTickSection({ claimed: () => true })
    await section.maybeTick({ lastSeatMemoryAt: 0 }, log)

    expect(withTeamDbVal((db) => getTeamKv(db, seatMemoryTidyKey(SEAT, ROOM)), null)).toBeNull()
    expect((memoryText().match(/^- /gm) ?? []).length).toBe(10)
  })

  it('app 2 không claim → tick no-op (queue + mark nguyên)', async () => {
    seedHome(SEAT_RO)
    enqueueSeatMemoryLesson(SEAT_RO, { lesson: 'không claim không ghi', room: 'orca' })
    markTidy(SEAT_RO)
    const section = createSeatMemoryTickSection({ claimed: () => false })
    const state: SeatMemoryTickState = { lastSeatMemoryAt: 0 }
    await section.maybeTick(state, log)

    expect(existsSync(memoryPath(SEAT_RO))).toBe(false) // không claim không tạo file room
    expect(readFileSync(legacyMemoryPath(SEAT_RO), 'utf8')).not.toContain('không claim không ghi')
    expect(readMark(SEAT_RO)).toBe('1')
    expect(state.lastSeatMemoryAt).toBe(0)
  })
})
