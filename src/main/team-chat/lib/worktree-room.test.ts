// worktree → room bất biến (spec 2026-12-24): ensureRoomForWorktree insert room
// id = basename worktree, idempotent qua INSERT OR IGNORE (pattern
// team-db-room-captain.test.ts: DB tạm THẬT qua test env).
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
}
const teamDb = {
  ...(await import('./team-db.mjs'))
} as unknown as TeamDbModule
const { ensureRoomForWorktree, roomIdForWorktree } = await import('./worktree-room')

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('ensureRoomForWorktree (worktree → room bất biến)', () => {
  it('tạo room id = basename worktree, worktree path đầy đủ', () => {
    teamDb.withTeamDb((db) => {
      ensureRoomForWorktree(db, '/repo/.wakii/worktrees/epic-tk_abc123')
      const row = db.prepare('SELECT id, worktree FROM rooms WHERE id = ?').get('epic-tk_abc123')
      expect(row).toEqual({
        id: 'epic-tk_abc123',
        worktree: '/repo/.wakii/worktrees/epic-tk_abc123'
      })
    })
  })

  it('idempotent — gọi lại cùng worktree không nổ, không nhân bản', () => {
    teamDb.withTeamDb((db) => {
      ensureRoomForWorktree(db, '/repo/wt/feat-a')
      ensureRoomForWorktree(db, '/repo/wt/feat-a')
      const rows = db.prepare('SELECT id FROM rooms WHERE id = ?').all('feat-a')
      expect(rows).toHaveLength(1)
    })
  })

  it('roomIdForWorktree slug hoá basename, cùng quy tắc IPC createRoom', () => {
    expect(roomIdForWorktree('/repo/.wakii/wt/My Feature (v2)/')).toBe('My-Feature--v2')
    expect(roomIdForWorktree('')).toBe('room')
  })
})
