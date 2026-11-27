// FIX-2 vòng 2 — 2 P1 warden review: seatId path traversal + withTeamDbVal
// nuốt lỗi write (pattern teamdb-val-swallows 18/11). Test file MỚI, không đụng
// test cũ mason. Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST
// static import) — tmp team-chat.db, kv thật; chỉ mock setTeamKv fail có điều kiện.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { writeSeatHome } from './seat-home'
import {
  seatMemoryQueueKey,
  enqueueSeatMemoryLesson,
  createSeatMemoryHost
} from './seat-memory-host'

// team-db.mjs không có d.mts — pattern repo: dynamic import + cast (builtin-autonomy-settings-persist.test.ts).
type TeamDbModule = {
  getTeamDb: () => unknown
  getTeamKv: (db: unknown, key: string) => unknown
}

// Mock có điều kiện: chỉ fail write trong 2 case write-fail (d/e) — case còn lại
// dùng kv thật của tmp db.
const mockState = vi.hoisted(() => ({ failRestOnce: false }))
vi.mock('./lib/team-db.mjs', async (importOriginal) => {
  const actual = (await importOriginal()) as {
    setTeamKv: (db: unknown, key: string, value: unknown) => unknown
  }
  return {
    ...actual,
    setTeamKv: (db: unknown, key: string, value: unknown) => {
      // case d: enqueue seat-fail luôn nổ
      if (key === 'team.chat.memory.queue.seat-fail') {
        throw new Error('db write fail (mock)')
      }
      // case e: fail ĐÚNG 1 lần khi host ghi rest (mảng rỗng) của seat-keep
      if (
        mockState.failRestOnce &&
        key === 'team.chat.memory.queue.seat-keep' &&
        Array.isArray(value) &&
        value.length === 0
      ) {
        mockState.failRestOnce = false
        throw new Error('db write fail (mock rest)')
      }
      return actual.setTeamKv(db as never, key, value)
    }
  }
})

function homesRoot(): string {
  return join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes')
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('FIX-2 P1-1 seatId path traversal', () => {
  it('seatId "../escape" → ghi CHỈ trong homes/<chuẩn hoá>, không file thoát homes/', async () => {
    await writeSeatHome({ id: '../escape', name: 'escape', kind: 'worker' })
    expect(existsSync(join(homesRoot(), 'escape', 'SOUL.md'))).toBe(true)
    expect(existsSync(join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'escape'))).toBe(false)

    const host = createSeatMemoryHost({ claimed: () => true })
    enqueueSeatMemoryLesson('../escape', { lesson: 'bài học traversal', room: 'orca' })
    await host.processQueue('../escape')
    // HOI-84: room 'orca' → ghi trong homes/escape/orca/, không file thoát homes/
    expect(existsSync(join(homesRoot(), 'escape', 'orca', 'MEMORY.md'))).toBe(true)
    expect(
      existsSync(join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'escape', 'MEMORY.md'))
    ).toBe(false)
    expect(existsSync(join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'escape', 'orca'))).toBe(
      false
    )
    expect(readFileSync(join(homesRoot(), 'escape', 'orca', 'MEMORY.md'), 'utf8')).toContain(
      'bài học traversal'
    )
  })

  it('seatId chỉ ký tự invalid → no-op, không tạo folder mới', async () => {
    const before = existsSync(homesRoot()) ? readdirSync(homesRoot()) : []
    await writeSeatHome({ id: '///', name: 'slash', kind: 'worker' })
    const after = existsSync(homesRoot()) ? readdirSync(homesRoot()) : []
    expect(after).toEqual(before)
  })
})

describe('FIX-2 P1-2 withTeamDbVal không nuốt lỗi write', () => {
  it('enqueueSeatMemoryLesson: write fail → throw (không nuốt im lặng)', () => {
    expect(() => enqueueSeatMemoryLesson('seat-fail', { lesson: 'x', room: 'orca' })).toThrow(
      /team-db kv write failed/
    )
  })

  it('processQueue: ghi rest fail → throw và entry nằm lại queue', async () => {
    await writeSeatHome({ id: 'seat-keep', name: 'keeper', kind: 'worker' })
    enqueueSeatMemoryLesson('seat-keep', { lesson: 'giữ entry khi fail', room: 'orca' })
    mockState.failRestOnce = true
    const host = createSeatMemoryHost({ claimed: () => true })
    await expect(host.processQueue('seat-keep')).rejects.toThrow(/team-db kv write failed/)
    const teamDb = (await import('./lib/team-db.mjs')) as unknown as TeamDbModule
    const queue = teamDb.getTeamKv(teamDb.getTeamDb(), seatMemoryQueueKey('seat-keep'))
    expect(Array.isArray(queue) && queue.length === 1).toBe(true)
  })
})
