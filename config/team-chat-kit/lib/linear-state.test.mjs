// HOI-46 B3 — Linear sync ngược: map status→state, kv dedupe idempotent,
// fail-soft (lỗi CLI không throw, không retry vô hạn). Seams inject — test
// KHÔNG gọi orca CLI thật.
import { describe, expect, it } from 'vitest'
import { linearStateFor, linearSyncKey, syncLinearTicketState, buildLinearDoneComment } from './linear-state.mjs'

const mkSeams = () => {
  const kv = new Map()
  const statusSets = []
  const comments = []
  return {
    kv,
    statusSets,
    comments,
    seams: {
      kvClaim: (key) => {
        if (kv.has(key)) {return false}
        kv.set(key, String(Date.now()))
        return true
      },
      kvSet: (key, val) => { kv.set(key, val) },
      runStatusSet: async (identifier, state) => { statusSets.push([identifier, state]) },
      runComment: async (identifier, text) => { comments.push([identifier, text]) },
    },
  }
}

describe('linearStateFor — map DB status → Linear state', () => {
  it('queued→Todo, planning/building/review/pr_open→In Progress, done→Done', () => {
    expect(linearStateFor('queued')).toBe('Todo')
    expect(linearStateFor('planning')).toBe('In Progress')
    expect(linearStateFor('building')).toBe('In Progress')
    expect(linearStateFor('review')).toBe('In Progress')
    expect(linearStateFor('pr_open')).toBe('In Progress')
    expect(linearStateFor('done')).toBe('Done')
  })

  it('blocked/canceled → null (recycle phụ trách riêng, seam này không đụng)', () => {
    expect(linearStateFor('blocked')).toBeNull()
    expect(linearStateFor('canceled')).toBeNull()
    expect(linearStateFor('')).toBeNull()
  })
})

describe('syncLinearTicketState — 1 seam chung idempotent, fail-soft', () => {
  const TICKET = { id: 'tk-1', identifier: 'WAK-101', issueId: 'i-1', status: 'queued' }

  it('lần đầu → status set đúng identifier + state, kvSet ghi dấu', async () => {
    const { kv, statusSets, seams } = mkSeams()
    const r = await syncLinearTicketState(TICKET, seams)
    expect(r).toMatchObject({ ok: true, skipped: false, state: 'Todo' })
    expect(statusSets).toEqual([['WAK-101', 'Todo']])
    expect(kv.has(linearSyncKey('tk-1', 'Todo'))).toBe(true)
  })

  it('sync lại cùng state → skipped, không gọi CLI lần 2 (idempotent)', async () => {
    const { statusSets, seams } = mkSeams()
    await syncLinearTicketState(TICKET, seams)
    const r2 = await syncLinearTicketState(TICKET, seams)
    expect(r2.skipped).toBe(true)
    expect(statusSets).toHaveLength(1)
  })

  it('đổi state → sync lại được (claim per state)', async () => {
    const { statusSets, seams } = mkSeams()
    await syncLinearTicketState(TICKET, seams)
    await syncLinearTicketState({ ...TICKET, status: 'building' }, seams)
    expect(statusSets).toEqual([['WAK-101', 'Todo'], ['WAK-101', 'In Progress']])
  })

  it('CLI lỗi → trả ok:false KHÔNG throw, không gọi lại (claim đã tiêu — không retry vô hạn)', async () => {
    const kv = new Map()
    let calls = 0
    const r1 = await syncLinearTicketState(TICKET, {
      kvClaim: (key) => {
        if (kv.has(key)) {return false}
        kv.set(key, '1')
        return true
      },
      runStatusSet: async () => { calls++; throw new Error('orca down') },
      log: () => {},
    })
    expect(r1.ok).toBe(false)
    expect(r1.error).toContain('orca down')
    const r2 = await syncLinearTicketState(TICKET, {
      kvClaim: (key) => {
        if (kv.has(key)) {return false}
        kv.set(key, '1')
        return true
      },
      runStatusSet: async () => { calls++; throw new Error('orca down') },
      log: () => {},
    })
    expect(r2.skipped).toBe(true)
    expect(calls).toBe(1)
  })

  it('linearState override — caller ép state (claim → In Progress dù status queued)', async () => {
    const { statusSets, seams } = mkSeams()
    const r = await syncLinearTicketState(TICKET, { ...seams, linearState: 'In Progress' })
    expect(r.state).toBe('In Progress')
    expect(statusSets).toEqual([['WAK-101', 'In Progress']])
  })

  it('commentText → comment mốc lên issue nguồn sau status set', async () => {
    const { comments, seams } = mkSeams()
    await syncLinearTicketState({ ...TICKET, prUrl: 'https://github.com/x/pull/9' }, {
      ...seams, linearState: 'Done', commentText: buildLinearDoneComment({ ...TICKET, prUrl: 'https://github.com/x/pull/9' }, 'orca'),
    })
    expect(comments).toHaveLength(1)
    expect(comments[0][0]).toBe('i-1')
    expect(comments[0][1]).toContain('https://github.com/x/pull/9')
    expect(comments[0][1]).toContain('WAK-101')
  })

  it('status không map (blocked) → skipped không đụng CLI', async () => {
    const { statusSets, seams } = mkSeams()
    const r = await syncLinearTicketState({ ...TICKET, status: 'blocked' }, seams)
    expect(r.skipped).toBe(true)
    expect(statusSets).toHaveLength(0)
  })
})
