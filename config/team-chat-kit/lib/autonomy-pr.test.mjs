// Slice 4 AUTONOMY (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 6): PR pipeline — review→pr_open + pr_url DB + comment issue nguồn +
// fail-safe blocked + giám sát merged→done. Pure lib, db + seams inject —
// KHÔNG gọi gh/network thật.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { initTeamDb, ensureRoom, insertTicket, transitionTicket, getTicket } from './team-db.mjs'
import {
  prBranchFor,
  promoteTicketToPr,
  blockTicketForPr,
  buildPrCommentText,
  buildMergeAuditText,
  buildPrReadyText,
  prGateDecision,
  pollPrStates,
} from './autonomy-pr.mjs'

const TICKET = { room: 'orca', provider: 'linear', issueId: 'i-1', identifier: 'WAK-101', title: 'Issue một' }

const mkDb = () => {
  const db = initTeamDb(':memory:')
  ensureRoom(db, 'orca', '/wt/orca')
  return db
}
const ticketInReview = (db, extra = {}) => {
  const t = insertTicket(db, { ...TICKET, ...extra })
  transitionTicket(db, t.id, 'planning')
  transitionTicket(db, t.id, 'building')
  transitionTicket(db, t.id, 'review')
  return getTicket(db, t.id)
}

describe('prBranchFor — branch per ticket (mục 6.1)', () => {
  it('feat/autonomy-<identifier-lower>', () => {
    expect(prBranchFor(TICKET)).toBe('feat/autonomy-wak-101')
  })

  it('identifier rỗng → fallback issueId', () => {
    expect(prBranchFor({ ...TICKET, identifier: '' })).toBe('feat/autonomy-i-1')
  })

  it('sanitize ký tự không hợp lệ branch (space, slash, ký tự lạ)', () => {
    expect(prBranchFor({ ...TICKET, identifier: 'WAK 101/X' })).toBe('feat/autonomy-wak-101-x')
  })
})

describe('promoteTicketToPr — review→pr_open + pr_url DB', () => {
  it('ticket ở review → pr_open, pr_url + pr_state vào DB', () => {
    const db = mkDb()
    const t = ticketInReview(db)
    const out = promoteTicketToPr(db, t.id, { prUrl: 'https://github.com/x/pull/9', prState: 'open' })
    expect(out.status).toBe('pr_open')
    const after = getTicket(db, t.id)
    expect(after.status).toBe('pr_open')
    expect(after.prUrl).toBe('https://github.com/x/pull/9')
    expect(after.prState).toBe('open')
  })

  it('ticket chưa tới review (queued/building/pr_open) → throw fail-loud, DB không đổi', () => {
    const db = mkDb()
    const t = insertTicket(db, TICKET)
    expect(() => promoteTicketToPr(db, t.id, { prUrl: 'u', prState: 'open' })).toThrow(t.id)
    expect(getTicket(db, t.id).status).toBe('queued')
    const t2 = ticketInReview(db, { issueId: 'i-2', identifier: 'WAK-102', title: 'hai' })
    promoteTicketToPr(db, t2.id, { prUrl: 'u', prState: 'open' })
    expect(() => promoteTicketToPr(db, t2.id, { prUrl: 'u2', prState: 'open' })).toThrow(t2.id)
  })

  it('ticket không tồn tại → throw', () => {
    const db = mkDb()
    expect(() => promoteTicketToPr(db, 'tk-không-có', { prUrl: 'u', prState: 'open' })).toThrow(/tk-không-có/)
  })
})

describe('blockTicketForPr — fail-safe READY-FOR-MANUAL-MERGE', () => {
  it('ticket ở review → blocked + lastError + notifyRoom (tin manual-merge do caller đăng)', () => {
    const db = mkDb()
    const t = ticketInReview(db)
    const r = blockTicketForPr(db, t.id, 'gh pr create fail: 422')
    expect(r.status).toBe('blocked')
    expect(r.notifyRoom).toBe(true)
    const after = getTicket(db, t.id)
    expect(after.status).toBe('blocked')
    expect(after.lastError).toContain('422')
  })

  it('terminal (done/blocked) → no-op, notifyRoom false', () => {
    const db = mkDb()
    const t = ticketInReview(db)
    blockTicketForPr(db, t.id, 'e1')
    const r = blockTicketForPr(db, t.id, 'e2')
    expect(r.notifyRoom).toBe(false)
    expect(getTicket(db, t.id).lastError).toContain('e1')
  })
})

describe('buildPrCommentText — comment issue nguồn (adapter seam slice 6)', () => {
  it('chứa identifier + PR URL + ghi rõ không auto-merge', () => {
    const txt = buildPrCommentText(TICKET, 'https://github.com/x/pull/9')
    expect(txt).toContain('WAK-101')
    expect(txt).toContain('https://github.com/x/pull/9')
    expect(txt).toMatch(/KHÔNG auto-merge/i)
  })
})

describe('buildMergeAuditText — audit trail merge (HOI-45 phần 2)', () => {
  it('1 dòng đủ 4 trường: instance, PR, tests, timestamp ISO', () => {
    const txt = buildMergeAuditText(TICKET, {
      instance: 'orca-dev', ci: 'CI 12 pass / 0 fail / 0 pending',
      prUrl: 'https://github.com/x/pull/9', ts: 1794800000000,
    })
    expect(txt).toContain('orca-dev merged https://github.com/x/pull/9')
    expect(txt).toContain('tests: CI 12 pass / 0 fail / 0 pending')
    expect(txt).toContain(new Date(1794800000000).toISOString())
    expect(txt).toContain('WAK-101')
    expect(txt.split('\n').length).toBe(1)
  })

  it('thiếu instance/ci → fallback rõ ràng, KHÔNG crash', () => {
    const txt = buildMergeAuditText({ ...TICKET, prUrl: 'https://github.com/x/pull/9' }, {})
    expect(txt).toContain('unknown-instance merged')
    expect(txt).toContain('tests: không thu được')
  })
})

describe('pollPrStates — giám sát pr_open → done khi CEO merge', () => {
  it('viewPr merged → ticket done, prState merged', async () => {
    const db = mkDb()
    const t = ticketInReview(db)
    promoteTicketToPr(db, t.id, { prUrl: 'u1', prState: 'open' })
    const out = await pollPrStates(db, 'orca', { viewPr: async () => 'merged', log: () => {} })
    expect(getTicket(db, t.id).status).toBe('done')
    expect(getTicket(db, t.id).prState).toBe('merged')
    expect(out.merged).toHaveLength(1)
  })

  it('viewPr open → giữ pr_open không đụng', async () => {
    const db = mkDb()
    const t = ticketInReview(db)
    promoteTicketToPr(db, t.id, { prUrl: 'u1', prState: 'open' })
    await pollPrStates(db, 'orca', { viewPr: async () => 'open', log: () => {} })
    expect(getTicket(db, t.id).status).toBe('pr_open')
  })

  // Ghi chú Captain duyệt slice 3: nhánh merged PHẢI tự truyền dod.prMerged —
  // pollPrStates không throw DoD thiếu ở đúng nhánh merged (nhánh open giữ
  // nguyên, không đụng seam done).
  it('nhánh merged tự có DoD — transition done không throw "DoD thiếu" (prMerged truyền tự động)', async () => {
    const db = mkDb()
    const t = ticketInReview(db)
    promoteTicketToPr(db, t.id, { prUrl: 'u1', prState: 'open' })
    await expect(pollPrStates(db, 'orca', { viewPr: async () => 'merged', log: () => {} })).resolves.toMatchObject({ merged: [{ id: t.id }] })
    expect(getTicket(db, t.id).status).toBe('done')
  })

  it('viewPr lỗi với 1 ticket → skip đó, ticket pr_open khác vẫn xử lý, không throw', async () => {
    const db = mkDb()
    const logs = []
    const t1 = ticketInReview(db)
    promoteTicketToPr(db, t1.id, { prUrl: 'u1', prState: 'open' })
    const t2rec = insertTicket(db, { ...TICKET, issueId: 'i-2', identifier: 'WAK-102', title: 'hai' })
    transitionTicket(db, t2rec.id, 'planning')
    transitionTicket(db, t2rec.id, 'building')
    transitionTicket(db, t2rec.id, 'review')
    promoteTicketToPr(db, t2rec.id, { prUrl: 'u2', prState: 'open' })
    const out = await pollPrStates(db, 'orca', {
      viewPr: async (ticket) => { if (ticket.prUrl === 'u1') throw new Error('gh down'); return 'merged' },
      log: (m) => logs.push(m),
    })
    expect(getTicket(db, t1.id).status).toBe('pr_open') // lỗi → giữ nguyên
    expect(getTicket(db, t2rec.id).status).toBe('done')
    expect(logs.some((l) => l.includes('gh down'))).toBe(true)
    expect(out.merged.map((t) => t.id)).toEqual([t2rec.id])
  })

  it('room không có ticket pr_open → không gọi viewPr', async () => {
    const db = mkDb()
    let calls = 0
    await pollPrStates(db, 'orca', { viewPr: async () => { calls++; return 'open' }, log: () => {} })
    expect(calls).toBe(0)
  })

  // HOI-53 mục 4 — rule encoded: pr_state 'merged' đã trong DB → flip done
  // KHÔNG cần viewPr (gh chết/repo xa vẫn flip), announce đúng 1 tin.
  it('pr_state merged trong DB → flip done không gọi viewPr + announce 1 tin', async () => {
    const db = mkDb()
    const t = ticketInReview(db)
    promoteTicketToPr(db, t.id, { prUrl: 'u1', prState: 'merged' })
    let calls = 0
    const announced = []
    const out = await pollPrStates(db, 'orca', {
      viewPr: async () => { calls++; return 'open' },
      announce: async (room, text) => announced.push({ room, text }),
      log: () => {},
    })
    expect(calls).toBe(0)
    expect(getTicket(db, t.id).status).toBe('done')
    expect(out.merged.map((x) => x.id)).toEqual([t.id])
    expect(announced).toHaveLength(1)
    expect(announced[0].room).toBe('orca')
    expect(announced[0].text).toContain('WAK-101')
  })

  it('idempotent — tick ×2 với pr_state merged: flip đúng 1 lần, announce không spam', async () => {
    const db = mkDb()
    const t = ticketInReview(db)
    promoteTicketToPr(db, t.id, { prUrl: 'u1', prState: 'merged' })
    const announced = []
    const opts = { viewPr: async () => 'open', announce: async (_room, text) => announced.push(text), log: () => {} }
    await pollPrStates(db, 'orca', opts)
    await pollPrStates(db, 'orca', opts)
    expect(getTicket(db, t.id).status).toBe('done')
    expect(announced).toHaveLength(1)
  })

  it('viewPr merged (DB chưa có merged) → vẫn flip + announce; announce lỗi không giết flip', async () => {
    const db = mkDb()
    const t = ticketInReview(db)
    promoteTicketToPr(db, t.id, { prUrl: 'u1', prState: 'open' })
    const announced = []
    const out = await pollPrStates(db, 'orca', {
      viewPr: async () => 'merged',
      announce: async () => { announced.push('x'); throw new Error('room down') },
      log: () => {},
    })
    expect(getTicket(db, t.id).status).toBe('done')
    expect(out.merged).toHaveLength(1)
    expect(announced).toHaveLength(1)
  })
})

// HOI-46 B2 — mock gh output theo format thật: statusCheckRollup (conclusion)
// + reviews (state). rollup caller tổng hợp {total, fail, pending}.
const ciGreen = { total: 2, fail: 0, pending: 0 }
const ciRed = { total: 2, fail: 1, pending: 0 }
const ciPending = { total: 2, fail: 0, pending: 1 }

describe('prGateDecision — quality gate PR (HOI-46 B2, KHÔNG tự merge)', () => {
  it('CI xanh + review APPROVED → ready', () => {
    expect(prGateDecision({ rollup: ciGreen, reviews: ['APPROVED'] }).action).toBe('ready')
    expect(prGateDecision({ rollup: ciGreen, reviews: ['COMMENTED', 'APPROVED'] }).action).toBe('ready')
  })

  it('CI đỏ → blocked kèm lý do ngắn', () => {
    const d = prGateDecision({ rollup: ciRed, reviews: ['APPROVED'] })
    expect(d.action).toBe('blocked')
    expect(d.reason).toContain('CI đỏ')
  })

  it('review CHANGES_REQUESTED (CI xanh) → blocked', () => {
    expect(prGateDecision({ rollup: ciGreen, reviews: ['CHANGES_REQUESTED'] }).action).toBe('blocked')
  })

  it('chưa có review APPROVED → wait, giữ nguyên', () => {
    expect(prGateDecision({ rollup: ciGreen, reviews: ['COMMENTED'] }).action).toBe('wait')
    expect(prGateDecision({ rollup: ciGreen, reviews: [] }).action).toBe('wait')
  })

  it('CI pending → wait; PR không có check nào → chưa đủ (wait)', () => {
    expect(prGateDecision({ rollup: ciPending, reviews: ['APPROVED'] }).action).toBe('wait')
    expect(prGateDecision({ rollup: { total: 0, fail: 0, pending: 0 }, reviews: ['APPROVED'] }).action).toBe('wait')
  })

  it('gh fail (rollup null) → wait fail-soft, KHÔNG block, KHÔNG crash', () => {
    expect(prGateDecision(null).action).toBe('wait')
    expect(prGateDecision({ rollup: null, reviews: null }).action).toBe('wait')
    expect(prGateDecision({ rollup: ciGreen, reviews: null }).action).toBe('wait')
  })
})

describe('buildPrReadyText — comment "PR ready" khi gate đủ (HOI-46 B2)', () => {
  it('chứa identifier + PR URL + tiêu chí gate + ghi rõ không auto-merge', () => {
    const txt = buildPrReadyText(TICKET, 'https://github.com/x/pull/9')
    expect(txt).toContain('WAK-101')
    expect(txt).toContain('https://github.com/x/pull/9')
    expect(txt).toMatch(/APPROVED/i)
    expect(txt).toMatch(/KHÔNG auto-merge/i)
    expect(txt.split('\n').length).toBe(1)
  })
})

describe('DoD S6 — KHÔNG auto-merge', () => {
  it('source lib/autonomy-pr.mjs không chứa lệnh merge nào', () => {
    const src = readFileSync(fileURLToPath(new URL('./autonomy-pr.mjs', import.meta.url)), 'utf8')
    expect(src).not.toMatch(/gh\s+pr\s+merge/)
    expect(src).not.toMatch(/pr\.merge|mergePr|autoMerge/i)
  })
})

// HOI-57 seam 1 — pollPrStates mở rộng: ticket blocked có pr_url + PR MERGED
// → done (cạnh blocked>done qua dod.prMerged). Chưa merged → giữ blocked.
const ticketBlockedWithPr = (db, issueId, identifier, { withPr = true } = {}) => {
  const t = insertTicket(db, { ...TICKET, issueId, identifier, title: identifier })
  transitionTicket(db, t.id, 'planning')
  transitionTicket(db, t.id, 'building')
  transitionTicket(db, t.id, 'review')
  promoteTicketToPr(db, t.id, { prUrl: 'https://github.com/x/pull/' + identifier, prState: 'open' })
  if (!withPr) db.prepare('UPDATE tickets SET pr_url = NULL WHERE id = ?').run(t.id)
  transitionTicket(db, t.id, 'blocked', { lastError: 'CI đỏ' })
  return getTicket(db, t.id)
}

describe('HOI-57 seam 1 — pollPrStates: blocked + PR merged → done', () => {
  it('blocked + pr_url + viewPr merged → done, prState merged, out.merged chứa', async () => {
    const db = mkDb()
    const t = ticketBlockedWithPr(db, 'i-s1-1', 'S1-A')
    const out = await pollPrStates(db, 'orca', { viewPr: async () => 'merged', log: () => {} })
    expect(getTicket(db, t.id).status).toBe('done')
    expect(getTicket(db, t.id).prState).toBe('merged')
    expect(out.merged.map((x) => x.id)).toEqual([t.id])
  })

  it('blocked + pr_url + viewPr open → vẫn blocked', async () => {
    const db = mkDb()
    const t = ticketBlockedWithPr(db, 'i-s1-2', 'S1-B')
    await pollPrStates(db, 'orca', { viewPr: async () => 'open', log: () => {} })
    expect(getTicket(db, t.id).status).toBe('blocked')
  })

  it('blocked KHÔNG pr_url → không gọi viewPr, giữ blocked', async () => {
    const db = mkDb()
    const t = ticketBlockedWithPr(db, 'i-s1-3', 'S1-C', { withPr: false })
    let calls = 0
    await pollPrStates(db, 'orca', { viewPr: async () => { calls++; return 'merged' }, log: () => {} })
    expect(calls).toBe(0)
    expect(getTicket(db, t.id).status).toBe('blocked')
  })

  it('blockIdempotent: blocked đã merged → done chạy 1 lần, tick sau không đụng lại', async () => {
    const db = mkDb()
    const t = ticketBlockedWithPr(db, 'i-s1-4', 'S1-D')
    await pollPrStates(db, 'orca', { viewPr: async () => 'merged', log: () => {} })
    expect(getTicket(db, t.id).status).toBe('done')
    // tick 2: done không còn trong query blocked/pr_open — idempotent
    const out = await pollPrStates(db, 'orca', { viewPr: async () => 'merged', log: () => {} })
    expect(out.merged).toHaveLength(0)
  })

  it('announce seam: flip blocked→done đăng 1 tin room', async () => {
    const db = mkDb()
    const t = ticketBlockedWithPr(db, 'i-s1-5', 'S1-E')
    const announced = []
    await pollPrStates(db, 'orca', {
      viewPr: async () => 'merged',
      announce: async (room, text) => announced.push({ room, text }),
      log: () => {},
    })
    expect(announced).toHaveLength(1)
    expect(announced[0].room).toBe('orca')
    expect(announced[0].text).toContain('S1-E')
  })
})
