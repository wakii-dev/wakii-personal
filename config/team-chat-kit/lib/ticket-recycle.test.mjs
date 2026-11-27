// HOI-45 phần 3 — recycle bin scripted: parse lệnh room + cancel/reopen 2 chiều
// DB tickets + Linear (seams fake). KHÔNG đụng orca CLI thật.
import { describe, expect, it } from 'vitest'
import { initTeamDb, ensureRoom, insertTicket, transitionTicket, getTicket } from './team-db.mjs'
import { parseRecycleCommand, recycleCancel, recycleReopen } from './ticket-recycle.mjs'

const TICKET = { room: 'orca', provider: 'linear', issueId: 'i-1', identifier: 'HOI-27', title: 'Ticket card' }

const mkDb = () => {
  const db = initTeamDb(':memory:')
  ensureRoom(db, 'orca', '/wt/orca')
  return db
}
const ticketBuilding = (db, extra = {}) => {
  const t = insertTicket(db, { ...TICKET, ...extra })
  transitionTicket(db, t.id, 'planning')
  transitionTicket(db, t.id, 'building')
  return t
}
const fakeLinear = () => {
  const calls = []
  return {
    calls,
    runStatusSet: async (id, state) => { calls.push(['status', id, state]) },
    runComment: async (id, text) => { calls.push(['comment', id, text]) },
  }
}

describe('parseRecycleCommand — lệnh room', () => {
  it('cancel kèm lý do nhiều từ', () => {
    expect(parseRecycleCommand('cancel HOI-27 trùng nội dung với HOI-33')).toEqual({
      action: 'cancel', identifier: 'HOI-27', reason: 'trùng nội dung với HOI-33',
    })
  })
  it('reopen không lý do', () => {
    expect(parseRecycleCommand('reopen HOI-27')).toEqual({ action: 'reopen', identifier: 'HOI-27', reason: '' })
  })
  it('tin thường / thiếu lý do → null', () => {
    expect(parseRecycleCommand('cancel HOI-27')).toBeNull()
    expect(parseRecycleCommand('xem lại ticket HOI-27 đi')).toBeNull()
    expect(parseRecycleCommand('')).toBeNull()
  })
})

describe('recycleCancel — cancel 2 chiều (DoD scripted)', () => {
  it('ticket building → canceled + cancel_reason + Linear status Canceled + comment lý do', async () => {
    const db = mkDb()
    const t = ticketBuilding(db)
    const lin = fakeLinear()
    const out = await recycleCancel(db, 'HOI-27', 'trùng HOI-33', lin)
    expect(out.ticket.status).toBe('canceled')
    expect(out.linearOk).toBe(true)
    expect(getTicket(db, t.id).cancelReason).toBe('trùng HOI-33')
    expect(lin.calls).toEqual([
      ['status', 'HOI-27', 'Canceled'],
      ['comment', 'HOI-27', expect.stringContaining('trùng HOI-33')],
    ])
  })

  it('ticket terminal (done/blocked) → throw fail-loud, KHÔNG đụng Linear', async () => {
    const db = mkDb()
    const t = ticketBuilding(db)
    transitionTicket(db, t.id, 'blocked', { lastError: 'x' })
    const lin = fakeLinear()
    await expect(recycleCancel(db, 'HOI-27', 'lý do', lin)).rejects.toThrow(/hủy cấm/)
    expect(lin.calls).toEqual([])
  })

  it('Linear lỗi → DB vẫn canceled (linearOk false), không ném', async () => {
    const db = mkDb()
    ticketBuilding(db)
    const logs = []
    const out = await recycleCancel(db, 'HOI-27', 'lý do', {
      runStatusSet: async () => { throw new Error('linear down') },
      log: (m) => logs.push(m),
    })
    expect(out.ticket.status).toBe('canceled')
    expect(out.linearOk).toBe(false)
    expect(logs.some((l) => l.includes('linear down'))).toBe(true)
  })

  it('identifier lạ → throw, không đụng Linear', async () => {
    const db = mkDb()
    const lin = fakeLinear()
    await expect(recycleCancel(db, 'HOI-KHÔNG-CÓ', 'lý do', lin)).rejects.toThrow(/không thấy/)
    expect(lin.calls).toEqual([])
  })
})

describe('recycleReopen — reopen 2 chiều (DoD scripted)', () => {
  it('canceled → queued, xoá cancel_reason, Linear về Todo + comment', async () => {
    const db = mkDb()
    ticketBuilding(db)
    await recycleCancel(db, 'HOI-27', 'trùng', fakeLinear())
    const lin = fakeLinear()
    const out = await recycleReopen(db, 'HOI-27', lin)
    expect(out.ticket.status).toBe('queued')
    expect(out.linearOk).toBe(true)
    expect(getTicket(db, out.ticket.id).cancelReason).toBeNull()
    expect(lin.calls[0]).toEqual(['status', 'HOI-27', 'Todo'])
    expect(lin.calls[1][0]).toBe('comment')
  })

  it('ticket chưa canceled → throw', async () => {
    const db = mkDb()
    ticketBuilding(db)
    await expect(recycleReopen(db, 'HOI-27', fakeLinear())).rejects.toThrow(/chỉ reopen từ canceled/)
  })

  it('reopen xong ticket vào lại queue bình thường (transition kế hợp lệ)', async () => {
    const db = mkDb()
    const t = ticketBuilding(db)
    await recycleCancel(db, 'HOI-27', 'trùng', fakeLinear())
    await recycleReopen(db, 'HOI-27', fakeLinear())
    expect(transitionTicket(db, t.id, 'planning').status).toBe('planning')
  })
})
