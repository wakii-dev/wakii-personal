// Acceptance tests RED cho Feature B SF-2 (DONE hook ghi MEMORY host-side) — design đã duyệt
// docs/superpowers/specs/2026-11-21-design-feature-b.md mục 2.2 + biên mục 4.
// RED đúng nghĩa: module ./seat-memory-host CHƯA tồn tại (Cannot find module) — không mock che impl.
// Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST static import) — tmp team-chat.db, kv thật.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { BOT_MEMORY_SEED } from '../bots/bot-home'
import { addBotMemoryFact, botMemoryDate } from '../../shared/bot-memory-lines'
import {
  seatMemoryQueueKey,
  seatMemoryTidyKey,
  enqueueSeatMemoryLesson,
  createSeatMemoryHost
} from './seat-memory-host'

const SEAT = 'seat-warden'
const ROOM = 'orca' // HOI-84: memory mang chiều room — facts ghi vào file room

function homesRoot(): string {
  return join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes')
}

function seatFolder(): string {
  return join(homesRoot(), SEAT)
}

function memoryPath(): string {
  return join(seatFolder(), ROOM, 'MEMORY.md')
}

function memoryText(): string {
  return readFileSync(memoryPath(), 'utf8')
}

function historyPath(): string {
  return join(
    process.env.ORCA_APP_DATA ?? '',
    'team-chat',
    'memory-history',
    `${encodeURIComponent(SEAT)}.jsonl`
  )
}

async function readKv(key: string): Promise<unknown> {
  const teamDb = (await import('./lib/team-db.mjs')) as {
    getTeamKv: (db: unknown, key: string) => unknown
    withTeamDbVal: (fn: (db: unknown) => unknown, fallback: unknown) => unknown
  }
  return teamDb.withTeamDbVal((db: unknown) => teamDb.getTeamKv(db, key), null)
}

function queueEmpty(value: unknown): boolean {
  return value === null || value === undefined || (Array.isArray(value) && value.length === 0)
}

/** Seed home đủ dùng cho host ghi: SOUL + MEMORY seed + seat.json id khớp.
 *  HOI-84: xoá room dirs — SEAT cố định dùng chung các test, room file của test
 *  trước không được rò vào test sau. */
function seedHome(): void {
  rmSync(join(seatFolder(), ROOM), { recursive: true, force: true })
  mkdirSync(join(seatFolder(), 'memory'), { recursive: true })
  writeFileSync(join(seatFolder(), 'SOUL.md'), 'soul ghế warden', 'utf8')
  writeFileSync(join(seatFolder(), 'MEMORY.md'), BOT_MEMORY_SEED, 'utf8')
  writeFileSync(
    join(seatFolder(), 'seat.json'),
    JSON.stringify({ id: SEAT, name: 'warden', kind: 'worker' }),
    'utf8'
  )
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('SF-2 DONE hook — lesson vào kv queue rồi host ghi MEMORY', () => {
  it('done --lesson → kv queue → host ghi 1 dòng fact có date + provenance room, xoá entry queue', async () => {
    seedHome()
    const at = Date.now()
    enqueueSeatMemoryLesson(SEAT, {
      lesson: 'vitest cần --config config/vitest.config.ts',
      room: 'orca',
      at
    })
    // Bài học nằm bền trong team-chat.db trước khi host kịp tick.
    expect(queueEmpty(await readKv(seatMemoryQueueKey(SEAT)))).toBe(false)

    const host = createSeatMemoryHost({ claimed: () => true })
    await host.processQueue(SEAT)

    const text = memoryText()
    expect(text).toContain(
      `- ${botMemoryDate(new Date())} vitest cần --config config/vitest.config.ts · from: orca`
    )
    // Consume xong entry phải biến mất khỏi queue.
    expect(queueEmpty(await readKv(seatMemoryQueueKey(SEAT)))).toBe(true)
  })

  it('mỗi lần host ghi để lại history row đủ để undo', async () => {
    seedHome()
    enqueueSeatMemoryLesson(SEAT, { lesson: 'bare vitest mất alias @/', room: 'orca' })
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.processQueue(SEAT)

    expect(existsSync(historyPath())).toBe(true)
    const rows = readFileSync(historyPath(), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
    const last = rows.at(-1)
    const serialized = JSON.stringify(last)
    expect(serialized).toContain('bare vitest mất alias @/')
    // Row phải mang đủ added/removed để undo (pattern bot-memory-history).
    expect(last).toHaveProperty('added')
    expect(last).toHaveProperty('removed')
  })

  it('terminal chết giữa chừng → queue giữ bài học, tick sau host retry thành công', async () => {
    seedHome()
    enqueueSeatMemoryLesson(SEAT, {
      lesson: 'done bin luôn truyền --channel tường minh',
      room: 'orca'
    })
    const host = createSeatMemoryHost({ claimed: () => true })
    // Mô phỏng chết giữa chừng: MEMORY.md room read-only → replaceText fail.
    mkdirSync(join(seatFolder(), ROOM), { recursive: true })
    writeFileSync(memoryPath(), BOT_MEMORY_SEED, 'utf8')
    chmodSync(memoryPath(), 0o444)
    try {
      await host.processQueue(SEAT).catch(() => {})
      // Bài học KHÔNG mất: entry vẫn nằm queue.
      expect(queueEmpty(await readKv(seatMemoryQueueKey(SEAT)))).toBe(false)
      expect(memoryText()).not.toContain('--channel tường minh')
    } finally {
      chmodSync(memoryPath(), 0o644)
    }
    // Tick kế: retry ghi thành công, queue rỗng.
    await host.processQueue(SEAT)
    expect(memoryText()).toContain('done bin luôn truyền --channel tường minh')
    expect(queueEmpty(await readKv(seatMemoryQueueKey(SEAT)))).toBe(true)
  })

  it('app thứ 2 chưa claim room → chỉ đọc, không consume queue', async () => {
    seedHome()
    enqueueSeatMemoryLesson(SEAT, { lesson: 'claim gate chặn app không claim', room: 'orca' })
    const hostSecondApp = createSeatMemoryHost({ claimed: () => false })
    await hostSecondApp.processQueue(SEAT)

    expect(queueEmpty(await readKv(seatMemoryQueueKey(SEAT)))).toBe(false)
    expect(existsSync(memoryPath())).toBe(false) // không tạo file room
    expect(readFileSync(join(seatFolder(), 'MEMORY.md'), 'utf8')).toBe(BOT_MEMORY_SEED)
  })

  it('2 lesson cùng tick → host ghi tuần tự đủ 2 dòng, không mất dòng nào', async () => {
    seedHome()
    enqueueSeatMemoryLesson(SEAT, { lesson: 'lesson A trước', room: 'orca' })
    enqueueSeatMemoryLesson(SEAT, { lesson: 'lesson B sau', room: 'orca' })
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.processQueue(SEAT)

    const text = memoryText()
    expect(text).toContain('lesson A trước')
    expect(text).toContain('lesson B sau')
    // Newest first: B (enqueue sau) nằm trên A.
    expect(text.indexOf('lesson B sau')).toBeLessThan(text.indexOf('lesson A trước'))
    expect(queueEmpty(await readKv(seatMemoryQueueKey(SEAT)))).toBe(true)
  })

  it('MEMORY vượt ngưỡng 240 dòng sau lần ghi → mark kv tidy cho seat', async () => {
    seedHome()
    // 239 fact có sẵn; lesson này đẩy qua 240 → host đánh dấu needsTidy.
    let text = BOT_MEMORY_SEED
    for (let i = 0; i < 239; i += 1) {
      text = addBotMemoryFact(text, `fact-${i}`, '2026-11-20')
    }
    mkdirSync(join(seatFolder(), ROOM), { recursive: true })
    writeFileSync(memoryPath(), text, 'utf8')
    enqueueSeatMemoryLesson(SEAT, { lesson: 'dòng thứ 240 chạm ngưỡng tidy', room: 'orca' })
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.processQueue(SEAT)

    expect(await readKv(seatMemoryTidyKey(SEAT, ROOM))).toBe('1')
    expect(memoryText()).toContain('dòng thứ 240 chạm ngưỡng tidy')
  })
})
