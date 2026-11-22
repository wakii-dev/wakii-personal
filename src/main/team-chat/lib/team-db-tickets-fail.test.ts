// Autonomy v2 SLICE 2 — bot turn fail path: attempts+1 → chưa chạm cap về
// queued (xoá dispatch), chạm cap 2 → blocked kèm last_error. Terminal
// (done/blocked/canceled) + pr_open → no-op (không hồi sinh ticket đã xong).
// DB tmp qua ORCA_APP_DATA (pattern bot-mention-tick-section.test.ts).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cleanupTeamChatWorkerTestEnv } from '../team-chat-worker-test-env'
import { withTeamDbVal, type TeamDb } from './team-db.mjs'

type TicketsModule = {
  insertTicket: (db: TeamDb, t: Record<string, unknown>) => unknown
  failAutonomyTicket: (db: TeamDb, id: string, reason: string) => unknown
  transitionTicket: (db: TeamDb, id: string, to: string, extra?: Record<string, unknown>) => unknown
}

type TeamDbModule = {
  withTeamDb: (fn: (db: TeamDb) => void) => void
  withTeamDbVal: <T>(fn: (db: TeamDb) => T, fallback: T) => T
  upsertRoom: (db: TeamDb, r: { id: string; worktree?: string; status?: string }) => void
}

let teamDb: TeamDbModule
let mod: TicketsModule

function seedTicket(id: string): void {
  teamDb.withTeamDb((db: TeamDb) => {
    teamDb.upsertRoom(db, { id: 'orca', worktree: '/tmp/wt/orca', status: 'open' })
    mod.insertTicket(db, {
      id,
      room: 'orca',
      issueId: `lin-${id}`,
      identifier: id.toUpperCase(),
      title: `ticket ${id}`
    })
  })
}

function transition(id: string, to: string, extra: Record<string, unknown> = {}): void {
  teamDb.withTeamDb((db: TeamDb) => {
    mod.transitionTicket(db, id, to, extra)
  })
}

function fail(id: string, reason: string): Record<string, unknown> | null {
  let out: Record<string, unknown> | null = null
  teamDb.withTeamDb((db: TeamDb) => {
    out = mod.failAutonomyTicket(db, id, reason) as Record<string, unknown> | null
  })
  return out
}

function readRow(id: string): Record<string, unknown> | null {
  return withTeamDbVal(
    (db: TeamDb) =>
      (db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as Record<string, unknown>) ?? null,
    null
  )
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

beforeAll(async () => {
  teamDb = (await import('./team-db.mjs')) as unknown as TeamDbModule
  mod = (await import('./team-db-tickets.mjs')) as unknown as TicketsModule
})

describe('Autonomy v2 SLICE 2 — failAutonomyTicket (bot turn fail)', () => {
  it('lần 1 (attempts 0→1) → về queued, xoá dispatch_id, last_error lý do', async () => {
    seedTicket('fail-a')
    transition('fail-a', 'planning')
    const out = fail('fail-a', 'bot turn lỗi network')
    expect(out).toMatchObject({ status: 'queued', attempts: 1, dispatchId: null })
    expect(String(readRow('fail-a')?.last_error)).toContain('bot turn lỗi network')
  })

  it('lần 2 chạm cap (attempts 1→2) → blocked, giữ last_error', async () => {
    seedTicket('fail-b')
    fail('fail-b', 'lần 1')
    const out = fail('fail-b', 'lần 2 cap')
    expect(out).toMatchObject({ status: 'blocked', attempts: 2 })
    expect(String(readRow('fail-b')?.last_error)).toContain('lần 2 cap')
  })

  it('ticket done → no-op (không hồi sinh)', async () => {
    seedTicket('fail-c')
    transition('fail-c', 'planning')
    transition('fail-c', 'building')
    transition('fail-c', 'review')
    transition('fail-c', 'pr_open')
    transition('fail-c', 'done', { dod: { prMerged: true } })
    const out = fail('fail-c', 'muộn quá')
    expect(out).toMatchObject({ status: 'done' })
  })

  it('ticket pr_open (chờ PR) → no-op', async () => {
    seedTicket('fail-d')
    transition('fail-d', 'planning')
    transition('fail-d', 'building')
    transition('fail-d', 'review')
    transition('fail-d', 'pr_open')
    const out = fail('fail-d', 'turn fail sau PR')
    expect(out).toMatchObject({ status: 'pr_open' })
  })

  it('id không tồn tại → null, không crash', () => {
    expect(fail('ghost-nonexistent', 'không có gì')).toBeNull()
  })
})
