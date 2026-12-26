// HOI-44 slice 1 — test healthSnapshot: pure đọc DB, zero-safe, tính phút oldest building.
import { describe, it, expect, beforeAll } from 'vitest'
import { initTeamDb, ensureRoom } from '../../lib/team-db.mjs'
import { healthSnapshot, healthLogLine, LAST_TICK_KEY } from './autonomy-health.mjs'

let db

// ticket thô với updated_at chủ động — đo oldest building không phụ thuộc Date.now
function rawTicket({ id, status, updatedMinAgo }) {
  const now = Date.now()
  db.prepare(`INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, created_at, updated_at)
    VALUES (?, ?, 'linear', ?, ?, '', ?, ?, ?)`)
    .run(id, 'r1', `issue-${  id}`, `HOI-T-${  id}`, status, now - 3600_000,
      updatedMinAgo == null ? now : now - updatedMinAgo * 60_000)
}

beforeAll(() => {
  db = initTeamDb(':memory:')
  ensureRoom(db, 'r1', '/wt/r1')
})

describe('healthSnapshot', () => {
  it('DB rỗng → zero-safe (không nổ, counts trống, null mọi thứ)', () => {
    expect(healthSnapshot(db)).toEqual({
      ticketsByStatus: {},
      oldestBuildingMin: null,
      blockedCount: 0,
      lastTickAt: null,
    })
  })

  it('đếm đúng theo status', () => {
    rawTicket({ id: 'a', status: 'queued' })
    rawTicket({ id: 'b', status: 'queued' })
    rawTicket({ id: 'c', status: 'building', updatedMinAgo: 12 })
    rawTicket({ id: 'd', status: 'done' })
    const s = healthSnapshot(db)
    expect(s.ticketsByStatus).toEqual({ queued: 2, building: 1, done: 1 })
  })

  it('oldest building tính phút từ updated_at (12 phút trước → 12)', () => {
    expect(healthSnapshot(db).oldestBuildingMin).toBe(12)
  })

  it('blockedCount đếm riêng; không building → oldestBuildingMin null', () => {
    db.prepare("UPDATE tickets SET status='blocked' WHERE id IN ('c','d')").run()
    const s = healthSnapshot(db)
    expect(s.blockedCount).toBe(2)
    expect(s.oldestBuildingMin).toBeNull()
  })

  it('HOI-55 slice D: ticket archived (done >24h) không đếm vào chỉ số', () => {
    const now = Date.now()
    db.prepare(`INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, created_at, updated_at, archived_at)
      VALUES ('e', 'r1', 'linear', 'issue-e', 'HOI-T-e', '', 'done', ?, ?, ?)`)
      .run(now - 3600_000, now, now - 60_000)
    const s = healthSnapshot(db)
    expect(s.ticketsByStatus).toEqual({ blocked: 2, queued: 2 })
    expect(s.blockedCount).toBe(2)
  })

  it('lastTickAt đọc từ kv health:lastTickAt', () => {
    const at = Date.now() - 60_000
    db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(LAST_TICK_KEY, String(at), at)
    expect(healthSnapshot(db).lastTickAt).toBe(at)
  })

  it('healthLogLine: dòng ngắn gọn có đủ chỉ số; snapshot trống → "trống"', () => {
    const line = healthLogLine(healthSnapshot(db))
    expect(line).toContain('queued=2')
    expect(line).toContain('blocked=2')
    expect(line).toContain('last_tick=1p-trước')
    const emptyLine = healthLogLine({ ticketsByStatus: {}, oldestBuildingMin: null, blockedCount: 0, lastTickAt: null })
    expect(emptyLine).toContain('trống')
    expect(emptyLine).toContain('last_tick=chưa-có')
  })
})
