// HOI-41 slice 1 — dependency graph: unit + DB test (initTeamDb ':memory:',
// pattern team-db-roundtrip). Bin bash gọi readyToUnblock qua node mỗi tick.
import { describe, expect, it } from 'vitest'
import { initTeamDb, getTicket } from './team-db.mjs'
import { parseDeps, unblockableTickets, readyToUnblock } from './autonomy-ticket-deps.mjs'

const T = (over = {}) => ({ id: 't1', status: 'blocked', depends_on: 'HOI-40', ...over })

describe('parseDeps — id parse an toàn', () => {
  it('trim + bỏ rỗng + giữ nguyên identifier', () => {
    expect(parseDeps('HOI-40, HOI-42,,HOI-43,')).toEqual(['HOI-40', 'HOI-42', 'HOI-43'])
  })
  it('null/undefined/rỗng → []', () => {
    expect(parseDeps(null)).toEqual([])
    expect(parseDeps(undefined)).toEqual([])
    expect(parseDeps('  ')).toEqual([])
  })
})

describe('unblockableTickets — pure', () => {
  it('blocked + MỌI tiền nhiệm done → mở', () => {
    expect(unblockableTickets([T({ depends_on: 'HOI-40,HOI-42' })], ['HOI-40', 'HOI-42'])).toEqual([T({ depends_on: 'HOI-40,HOI-42' })])
  })
  it('còn 1 tiền nhiệm chưa done → giữ blocked', () => {
    expect(unblockableTickets([T({ depends_on: 'HOI-40,HOI-42' })], ['HOI-40'])).toEqual([])
  })
  it('depends_on rỗng/null → không đụng', () => {
    expect(unblockableTickets([T({ depends_on: '' }), T({ depends_on: null })], ['HOI-40'])).toEqual([])
  })
  it('rows không phải mảng → rỗng, không throw', () => {
    expect(unblockableTickets(null, ['HOI-40'])).toEqual([])
  })
})

describe('readyToUnblock — DB thật (:memory: qua initTeamDb, có migration v7)', () => {
  // insertTicket ép status='queued' — seed SQL trần để đặt status/depends_on/last_error
  function seed(t) {
    const db = initTeamDb(':memory:')
    db.prepare("INSERT OR IGNORE INTO rooms (id, status, created_at) VALUES ('orca', 'open', 1)").run()
    for (const x of t) {
      db.prepare(`INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, attempts, last_error, depends_on, created_at, updated_at)
        VALUES (?, 'orca', 'linear', ?, ?, '', ?, 0, ?, ?, 1, 1)`)
        .run(x.id, x.issue_id, x.identifier, x.status, x.last_error ?? null, x.depends_on ?? null)
    }
    return db
  }
  const tick = (over) => ({ id: over.id || over.issue_id, issue_id: 'i1', identifier: 'HOI-40', status: 'queued', ...over })

  it('blocked + tiền nhiệm done → planning, last_error rỗng, trả identifier', () => {
    const db = seed([
      tick({ issue_id: 'a', identifier: 'HOI-40', status: 'done' }),
      tick({ issue_id: 'b', identifier: 'HOI-41', status: 'blocked', last_error: 'lane timeout 60m (building)', depends_on: 'HOI-40' }),
    ])
    expect(readyToUnblock(db)).toEqual(['HOI-41'])
    const t = getTicket(db, 'b')
    expect(t.status).toBe('planning')
    expect(t.lastError).toBe('')
  })

  it('còn 1 tiền nhiệm chưa done → giữ blocked, trả []', () => {
    const db = seed([
      tick({ issue_id: 'a', identifier: 'HOI-40', status: 'done' }),
      tick({ issue_id: 'c', identifier: 'HOI-42', status: 'building' }),
      tick({ issue_id: 'b', identifier: 'HOI-41', status: 'blocked', depends_on: 'HOI-40, HOI-42' }),
    ])
    expect(readyToUnblock(db)).toEqual([])
    expect(getTicket(db, 'b').status).toBe('blocked')
  })

  it('depends_on rỗng → không đụng (blocked thường vẫn blocked)', () => {
    const db = seed([tick({ issue_id: 'b', identifier: 'HOI-41', status: 'blocked', last_error: 'attempts cap' })])
    expect(readyToUnblock(db)).toEqual([])
    expect(getTicket(db, 'b').status).toBe('blocked')
  })

  it('idempotent: chạy lại ngay → [] (ticket đã planning)', () => {
    const db = seed([
      tick({ issue_id: 'a', identifier: 'HOI-40', status: 'done' }),
      tick({ issue_id: 'b', identifier: 'HOI-41', status: 'blocked', depends_on: 'HOI-40' }),
    ])
    expect(readyToUnblock(db)).toEqual(['HOI-41'])
    expect(readyToUnblock(db)).toEqual([])
  })
})
