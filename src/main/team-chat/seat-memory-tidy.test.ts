// Acceptance tests RED cho Feature B SF-4 (tidy chu kỳ + fallback prune-oldest) —
// design docs/superpowers/specs/2026-11-21-design-feature-b.md mục 2.3 + biên mục 4.
// Env: tmp ORCA_APP_DATA qua team-chat-worker-test-env (FIRST static import).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { addBotMemoryFact } from '../../shared/bot-memory-lines'
import { createSeatMemoryHost, seatMemoryTidyKey } from './seat-memory-host'
import { getTeamKv, setTeamKv, withTeamDbVal } from './lib/team-db.mjs'

// Nonce per import — file chạy nhiều vitest project chung worker, tránh nhiễm folder run trước.
const SEAT = `seat-tidy-warden-${Math.random().toString(36).slice(2, 8)}`

function seatFolder(): string {
  return join(process.env.ORCA_APP_DATA ?? '', 'team-chat', 'homes', SEAT)
}

function memoryPath(): string {
  return join(seatFolder(), 'MEMORY.md')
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

function seedHome(): void {
  mkdirSync(seatFolder(), { recursive: true })
  writeFileSync(join(seatFolder(), 'SOUL.md'), 'soul ghế', 'utf8')
  writeFileSync(
    join(seatFolder(), 'MEMORY.md'),
    '# Memory\n\nOne line per fact, newest first\n',
    'utf8'
  )
  writeFileSync(
    join(seatFolder(), 'seat.json'),
    JSON.stringify({ id: SEAT, name: 'tidy', kind: 'worker' }),
    'utf8'
  )
}

function seedFacts(n: number): void {
  let text = memoryText()
  for (let i = 0; i < n; i += 1) {
    text = addBotMemoryFact(text, `fact-${i}`, '2026-11-20')
  }
  writeFileSync(memoryPath(), text, 'utf8')
}

function markTidy(): void {
  withTeamDbVal((db) => {
    setTeamKv(db, seatMemoryTidyKey(SEAT), '1')
    return true
  }, null)
}

function readMark(): unknown {
  return withTeamDbVal((db) => getTeamKv(db, seatMemoryTidyKey(SEAT)), null)
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('SF-4 tidy — mark ≥240 → prune-oldest 20 dòng, history đủ undo', () => {
  it('tidyNow gom đúng 20 dòng cũ nhất: 30 fact → còn 10, mới nhất giữ', async () => {
    seedHome()
    seedFacts(30)
    markTidy()
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.tidyNow(SEAT)

    const text = memoryText()
    expect(text).not.toContain('fact-0')
    expect(text).not.toContain('fact-19')
    expect(text).toContain('fact-29')
    expect((text.match(/^- /gm) ?? []).length).toBe(10)
    // mark xoá sau khi chạy (tidy 1 lần/tick kể cả fail-fallback)
    expect(readMark()).toBeNull()
    // history row tidy đủ removed để undo
    const rows = readFileSync(historyPath(), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
    const tidyRow = rows.filter((r) => (r.by as { kind?: string } | undefined)?.kind === 'tidy')
    expect(tidyRow.length).toBeGreaterThan(0)
    const lastRemoved = (tidyRow.at(-1)?.removed ?? []) as unknown[]
    expect(lastRemoved.length).toBe(20)
  })

  it('undo row tidy → 20 dòng cũ quay lại đủ', async () => {
    seedHome()
    seedFacts(30)
    markTidy()
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.tidyNow(SEAT)
    const rows = (await host.listHistory(SEAT)).filter((r) => r.by?.kind === 'tidy')
    await host.undoRow(SEAT, rows.at(-1)!.id)
    expect((memoryText().match(/^- /gm) ?? []).length).toBe(30)
    expect(memoryText()).toContain('fact-0')
  })

  it('app 2 không claim → tidyNow no-op: file + mark nguyên', async () => {
    seedHome()
    seedFacts(30)
    markTidy()
    const before = memoryText()
    const host = createSeatMemoryHost({ claimed: () => false })
    await host.tidyNow(SEAT)
    expect(memoryText()).toBe(before)
    expect(readMark()).toBe('1')
  })

  it('chưa có mark → tidyNow vẫn chạy được khi gọi manual (nút Tidy Member Card)', async () => {
    seedHome()
    seedFacts(25)
    const host = createSeatMemoryHost({ claimed: () => true })
    await host.tidyNow(SEAT)
    expect((memoryText().match(/^- /gm) ?? []).length).toBe(5)
  })
})
