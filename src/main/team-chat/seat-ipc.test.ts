// Acceptance tests RED cho Feature B SF-3 (6 IPC seat cho Member Card) — design
// docs/superpowers/specs/2026-11-21-design-feature-b.md mục 3 + biên mục 4.
// RED đúng nghĩa: module ../ipc/team-chat-seat-handlers CHƯA tồn tại — không mock che impl.
// Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST static import) — không đụng app-data thật.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args?: unknown) => unknown>()
vi.mock('electron', () => ({
  ipcMain: {
    removeHandler: vi.fn((channel: string) => handlers.delete(channel)),
    handle: vi.fn(
      (channel: string, handler: (event: unknown, args?: unknown) => unknown) =>
        void handlers.set(channel, handler)
    )
  },
  BrowserWindow: { getAllWindows: () => [] }
}))

import { seatHomesRoot, writeSeatHome } from './seat-home'
import { registerTeamChatSeatHandlers } from '../ipc/team-chat-seat-handlers'
import { addBotMemoryFact, countBotMemoryLines } from '../../shared/bot-memory-lines'
import { BOT_MEMORY_SEED } from '../bots/bot-home'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'

// Nonce per import: file chạy qua nhiều vitest project chung worker (không
// isolate) → seat id phải unique mỗi lần import, tránh nhiễm folder run trước.
const NONCE = Math.random().toString(36).slice(2, 8)
const SEAT = `seat-ipc-warden-${NONCE}`

function seatFolder(seatId: string): string {
  return join(seatHomesRoot(), seatId)
}

function readHome(seatId: string, file: string): string {
  return readFileSync(join(seatFolder(seatId), file), 'utf8')
}

/** Seed home đủ dùng (parity mason seat-memory.test.ts seedHome). */
async function seedHome(seatId: string): Promise<void> {
  await writeSeatHome({ id: seatId, name: seatId, kind: 'worker' })
}

function seedFacts(seatId: string, n: number, date = '2026-11-20'): void {
  // Base sạch mỗi lần — memory không nhiễm fact của test trước (folder ghế dùng lại).
  let text = BOT_MEMORY_SEED
  for (let i = 0; i < n; i += 1) {
    text = addBotMemoryFact(text, `fact-${i}`, date)
  }
  writeFileSync(join(seatFolder(seatId), 'MEMORY.md'), text, 'utf8')
}

function call(channel: string, args?: unknown): unknown {
  const handler = handlers.get(channel)
  if (!handler) {
    throw new Error(`missing handler ${channel}`)
  }
  return handler(undefined, args)
}

let claimedNow = true

beforeEach(() => {
  handlers.clear()
  claimedNow = true
  registerTeamChatSeatHandlers({ claimed: () => claimedNow })
})

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('SF-3 seat IPC — teamChat:seatHome.get', () => {
  it('trả {soul, facts, count, cap 200, needsTidy} đọc từ home ghế', async () => {
    await seedHome(SEAT)
    seedFacts(SEAT, 5)
    const view = (await call('teamChat:seatHome.get', { seatId: SEAT })) as {
      soul: string | null
      facts: string[]
      count: number
      cap: number
      needsTidy: boolean
    }
    expect(typeof view.soul).toBe('string')
    expect(view.soul).toContain('warden')
    // count đếm theo session loader (mọi dòng, parity countBotMemoryLines)
    expect(view.count).toBe(countBotMemoryLines(readHome(SEAT, 'MEMORY.md')))
    expect(view.cap).toBe(200)
    expect(view.needsTidy).toBe(false)
    expect(view.facts.length).toBe(5)
    expect(view.facts[0]).toContain('fact-4')
  })

  it('needsTidy = true khi kv mark team.chat.memory.tidy.<seat> = 1', async () => {
    await seedHome(SEAT)
    seedFacts(SEAT, 3)
    withTeamDbVal((db) => {
      setTeamKv(db, `team.chat.memory.tidy.${SEAT}`, '1')
      return true
    }, null)
    const view = (await call('teamChat:seatHome.get', { seatId: SEAT })) as { needsTidy: boolean }
    expect(view.needsTidy).toBe(true)
  })

  it('ghế chưa có home → null (Member Card member thường)', async () => {
    expect(await call('teamChat:seatHome.get', { seatId: 'seat-chua-co' })).toBeNull()
  })
})

describe('SF-3 seat IPC — ghi qua claim gate', () => {
  it('seatSoul.set ghi SOUL.md (owner sửa bản sắc ghế)', async () => {
    await seedHome(SEAT)
    const res = (await call('teamChat:seatSoul.set', {
      seatId: SEAT,
      text: 'bản sắc mới do owner sửa'
    })) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(readHome(SEAT, 'SOUL.md')).toContain('bản sắc mới do owner sửa')
  })

  it('seatSoul.set seat.json khác id → ok:false seat_folder_not_owned', async () => {
    const seat = `seat-ipc-own-${NONCE}`
    await seedHome(seat)
    // 2 ghế trùng folder (roster đổi tay): seat.json mang id ghế khác → chặn ghi.
    writeFileSync(
      join(seatFolder(seat), 'seat.json'),
      JSON.stringify({ id: 'seat-other', name: 'x', kind: 'worker' }),
      'utf8'
    )
    const res = (await call('teamChat:seatSoul.set', {
      seatId: seat,
      text: 'ghi đè'
    })) as { ok: boolean; reason?: string }
    expect(res.ok).toBe(false)
    expect(res.reason).toBe('seat_folder_not_owned')
  })

  it('seatMemory.forget xoá 1 fact + history row đủ undo; seatHistory.list trả rows mới nhất đầu', async () => {
    await seedHome(SEAT)
    seedFacts(SEAT, 3)
    const factText = (
      await (call('teamChat:seatHome.get', { seatId: SEAT }) as Promise<{
        facts: string[]
      }>)
    ).facts[0]
    const res = (await call('teamChat:seatMemory.forget', {
      seatId: SEAT,
      fact: factText
    })) as { ok: boolean }
    expect(res.ok).toBe(true)
    expect(readHome(SEAT, 'MEMORY.md')).not.toContain('fact-2')

    const rows = (await call('teamChat:seatHistory.list', { seatId: SEAT })) as {
      id: string
      undoable?: boolean
    }[]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0].undoable).toBe(true)

    // undo khôi phục fact vừa xoá
    const res2 = (await call('teamChat:seatMemory.undo', {
      seatId: SEAT,
      rowId: rows[0].id
    })) as { ok: boolean }
    expect(res2.ok).toBe(true)
    expect(readHome(SEAT, 'MEMORY.md')).toContain('fact-2')
  })

  it('seatMemory.tidy gom 20 dòng cũ nhất (30 → 10) + xoá mark kv', async () => {
    await seedHome(SEAT)
    seedFacts(SEAT, 30)
    withTeamDbVal((db) => {
      setTeamKv(db, `team.chat.memory.tidy.${SEAT}`, '1')
      return true
    }, null)
    const res = (await call('teamChat:seatMemory.tidy', { seatId: SEAT })) as { ok: boolean }
    expect(res.ok).toBe(true)
    const text = readHome(SEAT, 'MEMORY.md')
    expect(text).not.toContain('fact-0') // dòng cũ nhất bị gom
    expect(text).toContain('fact-29') // dòng mới giữ
    expect((text.match(/^- /gm) ?? []).length).toBe(10)
    expect(withTeamDbVal((db) => getTeamKv(db, `team.chat.memory.tidy.${SEAT}`), null)).toBeNull()
  })

  it('app 2 KHÔNG claim → mọi GHI bị chặn (read-only), seatHome.get vẫn đọc được', async () => {
    await seedHome(SEAT)
    seedFacts(SEAT, 3)
    claimedNow = false
    const before = readHome(SEAT, 'MEMORY.md')
    for (const [channel, args] of [
      ['teamChat:seatSoul.set', { seatId: SEAT, text: 'x' }],
      ['teamChat:seatMemory.forget', { seatId: SEAT, fact: 'fact-0' }],
      ['teamChat:seatMemory.undo', { seatId: SEAT, rowId: 'whatever' }],
      ['teamChat:seatMemory.tidy', { seatId: SEAT }]
    ] as const) {
      const res = (await call(channel, args)) as { ok: boolean; reason?: string }
      expect(res.ok).toBe(false)
      expect(res.reason).toBe('not_claimed')
    }
    expect(readHome(SEAT, 'MEMORY.md')).toBe(before)
    const view = (await call('teamChat:seatHome.get', { seatId: SEAT })) as { count: number }
    expect(view.count).toBe(countBotMemoryLines(before))
  })
})
