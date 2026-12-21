import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { OrchestrationDb } from '../orchestration-db'
import { DEFAULT_MAIL_ROOM } from '../messages/message-insert'
import { SCHEMA_VERSION } from '../contract-constants'

describe('v52 room column (item 7)', () => {
  const tempRoots: string[] = []

  afterEach(() => {
    for (const root of tempRoots.splice(0)) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  function openDb(): OrchestrationDb {
    const root = mkdtempSync(join(tmpdir(), 'orca-room-column-migration-'))
    tempRoots.push(root)
    return new OrchestrationDb(join(root, 'orchestration.db'))
  }

  it('AC1 — migrate sets user_version to SCHEMA_VERSION (52) and messages has room', () => {
    const db = openDb()
    expect(db.db.pragma('user_version', { simple: true })).toBe(SCHEMA_VERSION)
    expect(SCHEMA_VERSION).toBe(52)
    expect(db.hasColumn('messages', 'room')).toBe(true)
    db.close()
  })

  it('AC1 — mail without room: dispatch/worker_done/question default to wakii-hq, others NULL', () => {
    const db = openDb()
    const dispatch = db.insertMessage({ from: 'a', to: 'b', subject: 'd', type: 'dispatch' })
    const done = db.insertMessage({ from: 'a', to: 'b', subject: 'w', type: 'worker_done' })
    const question = db.insertMessage({ from: 'a', to: 'b', subject: 'q', type: 'question' })
    const status = db.insertMessage({ from: 'a', to: 'b', subject: 's', type: 'status' })
    expect(dispatch.room).toBe(DEFAULT_MAIL_ROOM)
    expect(done.room).toBe(DEFAULT_MAIL_ROOM)
    expect(question.room).toBe(DEFAULT_MAIL_ROOM)
    expect(status.room).toBeNull()
    db.close()
  })

  it('AC1 — explicit room wins over the default', () => {
    const db = openDb()
    const row = db.insertMessage({
      from: 'a',
      to: 'b',
      subject: 'd',
      type: 'dispatch',
      room: 'sprint-x'
    })
    expect(row.room).toBe('sprint-x')
    db.close()
  })

  it('AC1/AC2 — rows written before v52 read back with room NULL and survive the migration', () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-room-column-pre52-'))
    tempRoots.push(root)
    const path = join(root, 'orchestration.db')
    const db = new OrchestrationDb(path)
    const before = db.insertMessage({ from: 'a', to: 'b', subject: 'old mail', type: 'status' })
    const countBefore = (db.db.prepare('SELECT COUNT(*) AS c FROM messages').get() as { c: number })
      .c
    db.close()

    const reopened = new OrchestrationDb(path)
    const after = reopened.db
      .prepare('SELECT * FROM messages WHERE id = ?')
      .get(before.id) as Record<string, unknown>
    const countAfter = (
      reopened.db.prepare('SELECT COUNT(*) AS c FROM messages').get() as { c: number }
    ).c
    expect(countBefore).toBe(countAfter)
    expect(after.room).toBeNull()
    reopened.close()
  })

  it('AC6 — migration is idempotent (reopen does not re-add or fail)', () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-room-column-idem-'))
    tempRoots.push(root)
    const path = join(root, 'orchestration.db')
    const first = new OrchestrationDb(path)
    first.close()
    const second = new OrchestrationDb(path)
    expect(second.db.pragma('user_version', { simple: true })).toBe(52)
    expect(second.hasColumn('messages', 'room')).toBe(true)
    second.close()
  })
})
