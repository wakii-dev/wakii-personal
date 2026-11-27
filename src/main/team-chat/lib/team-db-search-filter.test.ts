// HOI-64 — searchMessages filter tùy chọn (sender/kind/ts range) trên DB tạm
// THẬT (pattern team-chat-worker-digest-section.test.ts): sender=system chỉ trả
// tin system, kind=text + since cắt tin hôm qua, không filter = kết quả như cũ.
import { cleanupTeamChatWorkerTestEnv } from '../team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'

type TestDb = {
  prepare: (sql: string) => {
    run: (...p: unknown[]) => unknown
    get: (...p: unknown[]) => unknown
    all: (...p: unknown[]) => unknown[]
  }
}
type TeamDbModule = {
  withTeamDb: (fn: (db: TestDb) => void) => void
  upsertRoom: (db: TestDb, r: Record<string, unknown>) => unknown
  insertMessage: (db: TestDb, m: Record<string, unknown>) => unknown
  searchMessages: (
    db: TestDb,
    room: string,
    query: string,
    opts?: Record<string, unknown>
  ) => { id: number; sender: string; kind: string | null; text: string; ts: number }[]
}
const teamDb = {
  ...(await import('./team-db-search.mjs')),
  ...(await import('./team-db.mjs'))
} as unknown as TeamDbModule

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

const NOW = Date.now()
const H = 3_600_000

// 4 tin cùng chữ 'x': 2 system hôm nay, 1 worker hôm nay, 1 worker hôm qua.
function seedFixture(): void {
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id: 'flt', worktree: '/tmp/wt-flt', status: 'open' })
    teamDb.insertMessage(db, {
      room: 'flt',
      from: 'system',
      role: 'system',
      kind: 'system',
      text: 'x poll done',
      at: NOW - H
    })
    teamDb.insertMessage(db, {
      room: 'flt',
      from: 'system',
      role: 'system',
      kind: 'system',
      text: 'x watchdog wake',
      at: NOW - 2 * H
    })
    teamDb.insertMessage(db, {
      room: 'flt',
      from: 'weaver',
      role: 'worker',
      kind: 'text',
      text: 'x tin text weaver',
      at: NOW - 3 * H
    })
    teamDb.insertMessage(db, {
      room: 'flt',
      from: 'weaver',
      role: 'worker',
      kind: 'text',
      text: 'x tin text hôm qua',
      at: NOW - 26 * H
    })
  })
}

describe('searchMessages filters (HOI-64)', () => {
  seedFixture()

  it('filter sender=system chỉ trả tin system', () => {
    teamDb.withTeamDb((db) => {
      const rows = teamDb.searchMessages(db, 'flt', 'x', { sender: 'system' })
      expect(rows.length).toBe(2)
      expect(rows.map((r) => r.sender)).toEqual(['system', 'system'])
      // sender=weaver → chỉ tin worker
      const wv = teamDb.searchMessages(db, 'flt', 'x', { sender: 'weaver' })
      expect(wv.length).toBe(2)
      expect(wv.every((r) => r.sender === 'weaver')).toBe(true)
    })
  })

  it('kind=text + since hôm nay cắt tin hôm qua', () => {
    teamDb.withTeamDb((db) => {
      const since = NOW - 12 * H
      const rows = teamDb.searchMessages(db, 'flt', 'x', { kind: 'text', since })
      expect(rows.length).toBe(1)
      expect(rows[0]!.text).toBe('x tin text weaver')
      // không since → thấy cả 2 tin text
      const noSince = teamDb.searchMessages(db, 'flt', 'x', { kind: 'text' })
      expect(noSince.length).toBe(2)
      // kind=system không thấy tin text
      const sys = teamDb.searchMessages(db, 'flt', 'x', { kind: 'system' })
      expect(sys.length).toBe(2)
      expect(sys.every((r) => r.kind === 'system')).toBe(true)
    })
  })

  it('không filter = kết quả như cũ (backward)', () => {
    teamDb.withTeamDb((db) => {
      const plain = teamDb.searchMessages(db, 'flt', 'x')
      const withOpts = teamDb.searchMessages(db, 'flt', 'x', {})
      expect(withOpts).toEqual(plain)
      const undefinedOpts = teamDb.searchMessages(db, 'flt', 'x', {
        sender: undefined,
        kind: undefined,
        since: undefined,
        until: undefined
      })
      expect(undefinedOpts).toEqual(plain)
      expect(plain.length).toBe(4)
    })
  })
})
