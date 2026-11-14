// Task A (CEO 15/11): claim atomic ticket — worker cướp ticket queued →
// planning, nguyên tử cấp SQL theo identifier. 2 claim liên tiếp chỉ 1 thắng;
// thua không phải lỗi. Test trên :memory: DB — KHÔNG đụng DB thật.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let db
let mod

beforeAll(async () => {
  mod = await import('./team-db.mjs')
  db = mod.initTeamDb(':memory:')
  mod.ensureRoom(db, 'r1', '/wt/r1')
})

afterAll(() => {
  db?.close()
})

describe('claimTicketAtomic — claim ticket queued', () => {
  it('2 claim liên tiếp cùng ticket queued → 1 true, 1 false', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-cl-1', identifier: 'CL-1' })
    expect(t).not.toBeNull()
    expect(mod.claimTicketAtomic(db, 'CL-1')).toBe(true)
    expect(mod.claimTicketAtomic(db, 'CL-1')).toBe(false)
  })

  it('claim ticket trạng thái planning → false', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-cl-2', identifier: 'CL-2' })
    mod.claimTicketAtomic(db, 'CL-2') // queued → planning
    expect(mod.claimTicketAtomic(db, 'CL-2')).toBe(false)
    expect(mod.getTicket(db, t.id).status).toBe('planning')
  })

  it('claim ticket không tồn tại → false', () => {
    expect(mod.claimTicketAtomic(db, 'CL-KHÔNG-TỒN-TẠI')).toBe(false)
  })

  it('claim thành công → status đúng planning + updated_at mới', () => {
    const t = mod.insertTicket(db, { room: 'r1', provider: 'linear', issueId: 'iss-cl-3', identifier: 'CL-3' })
    const before = Date.now()
    expect(mod.claimTicketAtomic(db, 'CL-3')).toBe(true)
    const after = mod.getTicket(db, t.id)
    expect(after.status).toBe('planning')
    // strftime('%s') giây → ms có thể thấp hơn Date.now() tối đa ~1000ms
    expect(after.updatedAt).toBeGreaterThanOrEqual(before - 1100)
  })
})
