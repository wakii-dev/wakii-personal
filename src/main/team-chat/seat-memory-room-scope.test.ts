// HOI-84 quick fix — memory scoping theo room (acceptance tests):
// 2 room 2 project → memory room A không hiện trong turn room B (file tách,
// brief đúng room); room dùng lần đầu seed từ MEMORY legacy của ghế (không mất
// dữ liệu cũ, legacy giữ nguyên); tidy mark mang chiều room.
// Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST static import).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { addBotMemoryFact, botMemoryDate } from '../../shared/bot-memory-lines'
import { BOT_MEMORY_SEED } from '../bots/bot-home'
import { composeSeatBrief } from './seat-home'
import {
  createSeatMemoryHost,
  enqueueSeatMemoryLesson,
  seatMemoryTidyKey
} from './seat-memory-host'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'

// Nonce per import — file chạy nhiều vitest project chung worker.
const SEAT = `seat-room-scope-${Math.random().toString(36).slice(2, 8)}`
const ROOM_A = 'proj-alpha'
const ROOM_B = 'proj-beta'

const homesRoot = (): string => join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes')
const seatFolder = (): string => join(homesRoot(), SEAT)
const roomMemory = (room: string): string => join(seatFolder(), room, 'MEMORY.md')
const legacyMemory = (): string => join(seatFolder(), 'MEMORY.md')

function seedHome(): void {
  mkdirSync(seatFolder(), { recursive: true })
  writeFileSync(join(seatFolder(), 'SOUL.md'), 'soul ghế', 'utf8')
  writeFileSync(legacyMemory(), BOT_MEMORY_SEED, 'utf8')
  writeFileSync(
    join(seatFolder(), 'seat.json'),
    JSON.stringify({ id: SEAT, name: 'scoper', kind: 'worker' }),
    'utf8'
  )
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('HOI-84 — memory theo room, không trôi chéo', () => {
  it('2 room 2 project: lesson room A chỉ vào file room A, room B không thấy', async () => {
    seedHome()
    const host = createSeatMemoryHost({ claimed: () => true })
    enqueueSeatMemoryLesson(SEAT, {
      lesson: 'project alpha dùng vitest config riêng',
      room: ROOM_A
    })
    enqueueSeatMemoryLesson(SEAT, {
      lesson: 'project beta deploy qua compose dev',
      room: ROOM_B
    })
    await host.processQueue(SEAT)

    const textA = readFileSync(roomMemory(ROOM_A), 'utf8')
    const textB = readFileSync(roomMemory(ROOM_B), 'utf8')
    expect(textA).toContain(
      `- ${botMemoryDate(new Date())} project alpha dùng vitest config riêng · from: ${ROOM_A}`
    )
    expect(textA).not.toContain('project beta deploy qua compose dev')
    expect(textB).toContain('project beta deploy qua compose dev')
    expect(textB).not.toContain('project alpha dùng vitest config riêng')
    // legacy cấp ghế không bị ghi thêm
    expect(readFileSync(legacyMemory(), 'utf8')).toBe(BOT_MEMORY_SEED)
  })

  it('room dùng lần đầu seed từ MEMORY legacy của ghế — dữ liệu cũ không mất, legacy giữ nguyên', async () => {
    seedHome()
    writeFileSync(
      legacyMemory(),
      `${BOT_MEMORY_SEED}\n- 2026-11-20 bài học legacy của ghế\n`,
      'utf8'
    )
    const host = createSeatMemoryHost({ claimed: () => true })
    enqueueSeatMemoryLesson(SEAT, { lesson: 'fact mới room C', room: 'proj-gamma' })
    await host.processQueue(SEAT)

    const text = readFileSync(roomMemory('proj-gamma'), 'utf8')
    expect(text).toContain('bài học legacy của ghế') // seed từ legacy
    expect(text).toContain('fact mới room C')
    expect(readFileSync(legacyMemory(), 'utf8')).toContain('bài học legacy của ghế')
    expect(readFileSync(legacyMemory(), 'utf8')).not.toContain('fact mới room C')
  })

  it('composeSeatBrief đúng room: turn room A nạp memory A, không lộ memory B', async () => {
    seedHome()
    const host = createSeatMemoryHost({ claimed: () => true })
    enqueueSeatMemoryLesson(SEAT, { lesson: 'bí mật alpha', room: ROOM_A })
    enqueueSeatMemoryLesson(SEAT, { lesson: 'bí mật beta', room: ROOM_B })
    await host.processQueue(SEAT)

    const briefA = await composeSeatBrief(
      { id: SEAT, name: 'scoper', kind: 'worker' },
      'AGENT-MD',
      ROOM_A
    )
    expect(briefA).toContain('bí mật alpha')
    expect(briefA).not.toContain('bí mật beta')

    const briefB = await composeSeatBrief(
      { id: SEAT, name: 'scoper', kind: 'worker' },
      'AGENT-MD',
      ROOM_B
    )
    expect(briefB).toContain('bí mật beta')
    expect(briefB).not.toContain('bí mật alpha')
  })

  it('room chưa có file → brief fallback MEMORY legacy (dữ liệu cũ vẫn vào brief)', async () => {
    seedHome()
    writeFileSync(legacyMemory(), `${BOT_MEMORY_SEED}\n- 2026-11-20 cũ mà vàng\n`, 'utf8')
    const brief = await composeSeatBrief(
      { id: SEAT, name: 'scoper', kind: 'worker' },
      'AGENT-MD',
      'proj-fresh' // room chưa từng dùng — không có file
    )
    expect(brief).toContain('cũ mà vàng')
    expect(brief).not.toContain('bí mật alpha') // room khác không lộ
  })

  it('entry không room → vẫn ghi legacy cấp ghế (tương thích ngược)', async () => {
    seedHome()
    const host = createSeatMemoryHost({ claimed: () => true })
    enqueueSeatMemoryLesson(SEAT, { lesson: 'lesson không room', room: '' })
    await host.processQueue(SEAT)
    expect(readFileSync(legacyMemory(), 'utf8')).toContain('lesson không room')
  })

  it('tidy mark + tidyNow theo room: room A gom, room B nguyên', async () => {
    seedHome()
    mkdirSync(join(seatFolder(), ROOM_A), { recursive: true })
    mkdirSync(join(seatFolder(), ROOM_B), { recursive: true })
    let text = BOT_MEMORY_SEED
    for (let i = 0; i < 30; i += 1) {
      text = addBotMemoryFact(text, `afact-${i}`, '2026-11-20')
    }
    writeFileSync(roomMemory(ROOM_A), text, 'utf8')
    let textB = BOT_MEMORY_SEED
    for (let i = 0; i < 30; i += 1) {
      textB = addBotMemoryFact(textB, `bfact-${i}`, '2026-11-20')
    }
    writeFileSync(roomMemory(ROOM_B), textB, 'utf8')
    withTeamDbVal((db) => {
      setTeamKv(db, seatMemoryTidyKey(SEAT, ROOM_A), '1')
      return true
    }, null)

    const host = createSeatMemoryHost({ claimed: () => true })
    await host.tidyNow(SEAT, ROOM_A)

    expect((readFileSync(roomMemory(ROOM_A), 'utf8').match(/^- /gm) ?? []).length).toBe(10)
    expect(readFileSync(roomMemory(ROOM_A), 'utf8')).not.toContain('afact-0')
    expect(readFileSync(roomMemory(ROOM_A), 'utf8')).toContain('afact-29')
    expect((readFileSync(roomMemory(ROOM_B), 'utf8').match(/^- /gm) ?? []).length).toBe(30)
    expect(withTeamDbVal((db) => getTeamKv(db, seatMemoryTidyKey(SEAT, ROOM_A)), null)).toBeNull()
  })

  it('tidy room chưa có file → xoá mark, không nổ', async () => {
    seedHome()
    withTeamDbVal((db) => {
      setTeamKv(db, seatMemoryTidyKey(SEAT, 'proj-missing'), '1')
      return true
    }, null)
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.tidyNow(SEAT, 'proj-missing')
    expect(
      withTeamDbVal((db) => getTeamKv(db, seatMemoryTidyKey(SEAT, 'proj-missing')), null)
    ).toBeNull()
  })
})
