// BO-003 — test service DispatchIntent: per-test DB reset (file không nằm trong
// FRESH_DB_PER_TEST_FILES → tự dọn bảng) + migration v17 persist (mkdtemp mở
// DB mới 2 lần — pattern company-org-service.test.ts).
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { withTeamDbVal, withTeamDb, initTeamDb, upsertRoom } from './lib/team-db.mjs'
import { insertTicket } from './lib/team-db-tickets.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'

const cleanTables = () =>
  withTeamDbVal((db: TeamDb) => {
    db.prepare('DELETE FROM dispatch_intents').run()
    db.prepare('DELETE FROM company_audit_events').run()
    db.prepare('DELETE FROM tickets').run()
    db.prepare('DELETE FROM rooms').run()
    return true
  }, false)

beforeEach(() => {
  cleanTables()
})

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

const ROOM = 'bo003-test'
const TICKET_ID = 'tkn-bo003-1'

function seedTicket(): void {
  withTeamDb((db: TeamDb) => {
    upsertRoom(db, { id: ROOM, worktree: '/tmp/wt-bo003-test', status: 'open' })
    const inserted = insertTicket(db, {
      id: TICKET_ID,
      room: ROOM,
      provider: 'linear',
      issueId: 'BO-003-1',
      identifier: 'BO-003',
      title: 'dispatch intent test',
      priority: 2
    })
    if (!inserted) {
      throw new Error('seedTicket: insertTicket trùng — bảng chưa dọn?')
    }
  })
}

const baseInput = (over: Record<string, unknown> = {}) => ({
  ticketId: TICKET_ID,
  action: 'autonomy_cron',
  actorBotId: null,
  targetBotId: null,
  resourceScope: '[]',
  policyVersion: 'company_strict@1',
  dependencySnapshot: JSON.stringify({
    state: 'not_required',
    blockers: [],
    checkedAt: 1_700_000_000_000
  }),
  actor: 'autonomy_cron',
  ...over
})

type AuditRow = {
  action: unknown
  subject_type: unknown
  subject_id: unknown
  after_json: unknown
}

function auditRows(subjectId: string): AuditRow[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        db
          .prepare(
            'SELECT action, subject_type, subject_id, after_json FROM company_audit_events WHERE subject_id = ? ORDER BY created_at ASC'
          )
          .all(subjectId) as AuditRow[],
      [] as AuditRow[]
    ) ?? []
  )
}

describe('company-dispatch-service (BO-003)', () => {
  it('createAuthorizedDispatchIntent → row authorized + audit dispatch_intent.authorized', async () => {
    const svc = await import('./company-dispatch-service')
    seedTicket()
    const intent = svc.createAuthorizedDispatchIntent(baseInput() as never)
    expect(intent.status).toBe('authorized')
    expect(intent.policyVersion).toBe('company_strict@1')
    expect(intent.action).toBe('autonomy_cron')
    const stored = svc.getDispatchIntent(intent.intentId)
    expect(stored?.status).toBe('authorized')
    expect(stored?.ticketId).toBe(TICKET_ID)
    const audits = auditRows(intent.intentId)
    expect(audits).toHaveLength(1)
    expect(audits[0].action).toBe('dispatch_intent.authorized')
    expect(audits[0].subject_type).toBe('dispatch_intent')
    expect(JSON.parse(String(audits[0].after_json)).status).toBe('authorized')
  })

  it('createDeniedDispatchIntent → status denied + reason vào after_json', async () => {
    const svc = await import('./company-dispatch-service')
    seedTicket()
    const intent = svc.createDeniedDispatchIntent(
      baseInput() as never,
      'BO-002: ticket còn blocker active'
    )
    expect(intent.status).toBe('denied')
    const audits = auditRows(intent.intentId)
    expect(audits).toHaveLength(1)
    expect(audits[0].action).toBe('dispatch_intent.denied')
    const after = JSON.parse(String(audits[0].after_json))
    expect(after.status).toBe('denied')
    expect(after.reason).toBe('BO-002: ticket còn blocker active')
  })

  it('markDispatchIntentClaimed: authorized → claimed + audit; lần 2 throw (lost race)', async () => {
    const svc = await import('./company-dispatch-service')
    seedTicket()
    const intent = svc.createAuthorizedDispatchIntent(baseInput() as never)
    const claimed = svc.markDispatchIntentClaimed(intent.intentId)
    expect(claimed.status).toBe('claimed')
    const audits = auditRows(intent.intentId)
    expect(audits.map((a) => String(a.action))).toEqual([
      'dispatch_intent.authorized',
      'dispatch_intent.claimed'
    ])
    // Claimed lần 2 = lost race → throw, row KHÔNG đổi.
    expect(() => svc.markDispatchIntentClaimed(intent.intentId)).toThrow(/authorized/)
    expect(svc.getDispatchIntent(intent.intentId)?.status).toBe('claimed')
  })

  it('markDispatchIntentClaimed intent id lạ → throw, không ghi audit', async () => {
    const svc = await import('./company-dispatch-service')
    expect(() => svc.markDispatchIntentClaimed('nope-404')).toThrow()
    expect(auditRows('nope-404')).toHaveLength(0)
  })

  it('validate throw NGOÀI withTeamDbVal: ticketId/action/policy_version rỗng, snapshot hỏng JSON', async () => {
    const svc = await import('./company-dispatch-service')
    expect(() =>
      svc.createAuthorizedDispatchIntent(baseInput({ ticketId: '  ' }) as never)
    ).toThrow(/ticket_id/)
    expect(() => svc.createAuthorizedDispatchIntent(baseInput({ action: '' }) as never)).toThrow(
      /action/
    )
    expect(() =>
      svc.createAuthorizedDispatchIntent(baseInput({ policyVersion: '' }) as never)
    ).toThrow(/policy_version/)
    expect(() =>
      svc.createAuthorizedDispatchIntent(baseInput({ dependencySnapshot: '{hỏng' }) as never)
    ).toThrow(/dependency_snapshot/)
    expect(() => svc.listDispatchIntentsByTicket('')).toThrow(/ticket_id/)
    expect(() => svc.getDispatchIntent('')).toThrow(/id/)
  })

  it('listDispatchIntentsByTicket → theo created_at tăng dần; ticket khác rỗng', async () => {
    const svc = await import('./company-dispatch-service')
    seedTicket()
    const first = svc.createAuthorizedDispatchIntent(baseInput() as never)
    const second = svc.createDeniedDispatchIntent(baseInput() as never, 'later deny')
    const list = svc.listDispatchIntentsByTicket(TICKET_ID)
    expect(list.map((i) => i.intentId)).toEqual([first.intentId, second.intentId])
    expect(svc.listDispatchIntentsByTicket('tkn-khac')).toEqual([])
  })

  it('migration v17 persist: DB mới áp v17, mở lại không re-run', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bo003-dispatch-'))
    const dbPath = join(dir, 'team-chat.db')
    try {
      let db = initTeamDb(dbPath)
      const row = db
        .prepare('SELECT COUNT(*) AS n FROM schema_migrations WHERE version = 17')
        .get() as { n: number }
      expect(row.n).toBe(1)
      // Bảng + index tồn tại thật.
      db.prepare(
        "INSERT INTO dispatch_intents (id, ticket_id, action, resource_scope, policy_version, dependency_snapshot, status, created_at, updated_at) VALUES ('probe', 't', 'a', '[]', 'p', '{}', 'authorized', 1, 1)"
      ).run()
      db.close?.()
      // Reopen — migration không chạy lại (không nổ, không duplicate).
      db = initTeamDb(dbPath)
      const again = db
        .prepare('SELECT COUNT(*) AS n FROM schema_migrations WHERE version = 17')
        .get() as { n: number }
      expect(again.n).toBe(1)
      db.close?.()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
