// v24 rooms.captain_session_id — migration tự chạy khi initTeamDb + round-trip
// captainSessionId qua upsertRoomFull → loadRoomsDb (pattern
// team-db-search-filter.test.ts: DB tạm THẬT qua test env).
import { cleanupTeamChatWorkerTestEnv } from '../team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'

type TestDb = {
  prepare: (sql: string) => {
    run: (...p: unknown[]) => unknown
    get: (...p: unknown[]) => unknown
    all: (...p: unknown[]) => { name: string }[]
  }
}
type TeamDbModule = {
  withTeamDb: (fn: (db: TestDb) => void) => void
  upsertRoomFull: (db: TestDb, r: Record<string, unknown>) => unknown
  loadRoomsDb: (db: TestDb) => Record<string, Record<string, unknown>>
}
const teamDb = {
  ...(await import('./team-db.mjs'))
} as unknown as TeamDbModule

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('rooms.captain_session_id (v24)', () => {
  it('migration tự thêm cột + round-trip captainSessionId qua upsertRoomFull/loadRoomsDb', () => {
    teamDb.withTeamDb((db) => {
      const cols = db
        .prepare('PRAGMA table_info(rooms)')
        .all()
        .map((c) => c.name)
      expect(cols).toContain('captain_session_id')

      teamDb.upsertRoomFull(db, {
        id: 'cap-room',
        worktree: '/tmp/wt-cap',
        feature: 'cap',
        captainSessionId: 'sess-1'
      })
      const loaded = teamDb.loadRoomsDb(db)
      expect(loaded['cap-room'].captainSessionId).toBe('sess-1')
    })
  })

  it('room thiếu captain → null; upsert lại không captain xoá giá trị cũ', () => {
    teamDb.withTeamDb((db) => {
      teamDb.upsertRoomFull(db, { id: 'cap-null', worktree: '/tmp/wt-null' })
      expect(teamDb.loadRoomsDb(db)['cap-null'].captainSessionId).toBeNull()

      teamDb.upsertRoomFull(db, {
        id: 'cap-null',
        worktree: '/tmp/wt-null',
        captainSessionId: 'sess-2'
      })
      teamDb.upsertRoomFull(db, { id: 'cap-null', worktree: '/tmp/wt-null' })
      expect(teamDb.loadRoomsDb(db)['cap-null'].captainSessionId).toBeNull()
    })
  })
})
