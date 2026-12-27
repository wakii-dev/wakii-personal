// HOI-53 mục 1 — sweep worktree tự động: sau ticket done-flip, điểm room có
// worktree rác (không ticket non-terminal, không worker sống) → remove qua
// seam. KHÔNG đụng worktree đang active, KHÔNG đụng path keep (repo chính).
import { describe, expect, it } from 'vitest'
import { selectSweepRooms, sweepWorktrees } from './worktree-sweep.mjs'

const room = (id, wt) => ({ id, worktree: wt })

describe('selectSweepRooms — chọn room worktree rác, bỏ room active', () => {
  it('ticket done + không worker sống → vào danh sách sweep', () => {
    const out = selectSweepRooms({
      rooms: [room('sf-1', '/wt/sf-1')],
      activeRooms: new Set(),
      keepPaths: [],
    })
    expect(out.map((r) => r.id)).toEqual(['sf-1'])
  })

  it('room active (ticket non-terminal hoặc worker sống) → KHÔNG đụng', () => {
    const out = selectSweepRooms({
      rooms: [room('sf-1', '/wt/sf-1'), room('orca', '/wt/orca')],
      activeRooms: new Set(['sf-1', 'orca']),
      keepPaths: [],
    })
    expect(out).toEqual([])
  })

  it('worktree trống hoặc path trong keepPaths (repo chính) → bỏ qua', () => {
    const out = selectSweepRooms({
      rooms: [room('a', ''), room('main', '/repo/main'), room('b', '/wt/b')],
      activeRooms: new Set(),
      keepPaths: ['/repo/main'],
    })
    expect(out.map((r) => r.id)).toEqual(['b'])
  })

  it('rootAllow — path ngoài root (primary checkout) KHÔNG BAO GIỜ vào sweep, kể cả active-check hụt tick', () => {
    const out = selectSweepRooms({
      rooms: [
        room('orca', '/Users/x/Desktop/projects/orca'),      // repo chính — ngoài root
        room('hub', '/Users/x/Desktop/projects/hub-store'),  // primary checkout khác
        room('sf-9', '/Users/x/orca/workspaces/orca/autonomy-hoi-53'), // child worktree thật
        room('edge', '/Users/x/orca/workspaces-orca/lookalike'), // prefix giống nhưng KHÔNG dưới root
      ],
      activeRooms: new Set(), // cố tình rỗng — guard phải chặn bằng root
      keepPaths: [],
      rootAllow: '/Users/x/orca/workspaces',
    })
    expect(out.map((r) => r.id)).toEqual(['sf-9'])
  })
})

describe('sweepWorktrees — seam remove, có rác → remove; không rác → no-op', () => {
  it('có rác → remove từng path, log từng đường; remove lỗi → failed, không giết vòng', async () => {
    const removed = []
    const logs = []
    const out = await sweepWorktrees({
      candidates: [room('sf-1', '/wt/sf-1'), room('sf-2', '/wt/sf-2')],
      remove: async (wt) => { if (wt === '/wt/sf-2') {throw new Error('dirty worktree');} removed.push(wt) },
      log: (m) => logs.push(m),
    })
    expect(removed).toEqual(['/wt/sf-1'])
    expect(out.removed).toEqual(['/wt/sf-1'])
    expect(out.failed).toEqual(['/wt/sf-2'])
    expect(logs.some((l) => l.includes('/wt/sf-1'))).toBe(true)
    expect(logs.some((l) => l.includes('dirty'))).toBe(true)
  })

  it('không rác → no-op, không gọi remove', async () => {
    let calls = 0
    const out = await sweepWorktrees({ candidates: [], remove: async () => { calls++ }, log: () => {} })
    expect(calls).toBe(0)
    expect(out).toEqual({ removed: [], failed: [] })
  })
})
