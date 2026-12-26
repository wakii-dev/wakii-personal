// Slice 3 AUTONOMY (spec docs/superpowers/specs/2026-11-13-autonomy-linear-pr.md
// mục 5 + 9): captain wake + policy [PLAN] tự duyệt + guard attempts→blocked.
// Pure lib — KHÔNG mạng, KHÔNG DB thật (recordDispatchFail nhận db object test).
import { describe, expect, it } from 'vitest'
import { initTeamDb, ensureRoom, insertTicket, getTicket } from './team-db.mjs'
import {
  autonomyPolicyText,
  autonomyBriefRules,
  isKillSwitchMessage,
  ticketRoomMessage,
  blockedRoomMessage,
  recordDispatchFail,
} from './autonomy-captain.mjs'

const TICKET = { room: 'orca', provider: 'linear', issueId: 'i-1', identifier: 'WAK-101', title: 'Issue một' }

describe('autonomyPolicyText — policy tự duyệt mục 5.1', () => {
  it('chứa đủ 4 điều kiện tự duyệt', () => {
    const t = autonomyPolicyText()
    expect(t).toMatch(/scope/i)
    expect(t).toMatch(/migration|secret|workflow release|permission/i)
    expect(t).toMatch(/DoD|test/i)
    expect(t).toMatch(/1 ngày|≤ 1 ngày|tách ticket/i)
  })

  it('cấm rõ ràng việc chờ duyệt CEO từng plan', () => {
    const t = autonomyPolicyText()
    expect(t).toMatch(/KHÔNG chờ (CEO|Wakii)/i)
    expect(t).not.toMatch(/đợi duyệt/i) // không lại nhắc "đợi duyệt" không phủ định
  })

  it('nêu việc vi phạm → blocked + comment task source', () => {
    const t = autonomyPolicyText()
    expect(t).toMatch(/blocked/i)
  })
})

describe('ticketRoomMessage / blockedRoomMessage — tin room', () => {
  it('tin ticket chứa identifier + title + policy marker', () => {
    const m = ticketRoomMessage(TICKET, { maxConcurrent: 1 })
    expect(m).toContain('WAK-101')
    expect(m).toContain('Issue một')
    expect(m).toMatch(/autonomy/i)
    expect(m).toContain('maxConcurrent 1')
  })

  it('tin blocked chứa identifier + lastError', () => {
    const m = blockedRoomMessage(TICKET, 'linear down 500')
    expect(m).toContain('WAK-101')
    expect(m).toContain('linear down 500')
    expect(m).toMatch(/blocked/i)
  })
})

describe('recordDispatchFail — attempts → blocked', () => {
  const mkDb = () => {
    const db = initTeamDb(':memory:')
    ensureRoom(db, 'orca', '/wt/orca')
    return db
  }

  it('fail lần 1 → attempts=1, GIỮ state không-terminal, không blocked', () => {
    const db = mkDb()
    const t = insertTicket(db, TICKET)
    const r = recordDispatchFail(db, t.id, 'worker-start timeout')
    expect(r.status).not.toBe('blocked')
    expect(r.attempts).toBe(1)
    expect(getTicket(db, t.id).status).toBe(t.status) // queued giữ nguyên
    expect(getTicket(db, t.id).attempts).toBe(1)
  })

  it('fail lần 2 → blocked + lastError + flag báo room', () => {
    const db = mkDb()
    const t = insertTicket(db, TICKET)
    recordDispatchFail(db, t.id, 'lỗi A')
    const r = recordDispatchFail(db, t.id, 'lỗi A lần 2')
    expect(r.status).toBe('blocked')
    expect(r.notifyRoom).toBe(true)
    const after = getTicket(db, t.id)
    expect(after.status).toBe('blocked')
    expect(after.lastError).toContain('lỗi A lần 2')
    expect(after.attempts).toBe(2)
  })

  it('ticket blocked sẵn → no-op, không throw, không đếm thêm', () => {
    const db = mkDb()
    const t = insertTicket(db, TICKET)
    recordDispatchFail(db, t.id, 'e1')
    recordDispatchFail(db, t.id, 'e2')
    const before = getTicket(db, t.id)
    const r = recordDispatchFail(db, t.id, 'e3')
    expect(r.status).toBe('blocked')
    expect(r.notifyRoom).toBe(false)
    expect(getTicket(db, t.id).attempts).toBe(2)
    expect(getTicket(db, t.id).lastError).toBe(before.lastError)
  })

  it('ticket không tồn tại → throw fail-loud (không nuốt câm)', () => {
    const db = mkDb()
    expect(() => recordDispatchFail(db, 'tk-không-có', 'e')).toThrow(/tk-không-có/)
  })
})

describe('poll wake seam — wake nhận tickets (slice 3 mở rộng)', () => {
  it('pollTick gọi wake(room, tickets) với ticket mới insert', async () => {
    const { createAutonomyPoll } = await import('./autonomy-poll.mjs')
    const seen = []
    const poll = createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'p', stateIds: ['st'] },
        maxConcurrent: 2, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => [
        { issueId: 'i-1', identifier: 'WAK-1', title: 'A', updatedAt: '2026-11-13T10:00:00.000Z', stateId: 'st' },
        { issueId: 'i-2', identifier: 'WAK-2', title: 'B', updatedAt: '2026-11-13T09:00:00.000Z', stateId: 'st' },
      ],
      enqueue: async ({ provider, issue }) => ({ id: `tk-${  issue.issueId}`, provider, identifier: issue.identifier }),
      countActive: async () => 0,
      writeSettings: async () => {},
      wake: async (room, tickets) => { seen.push({ room, tickets }) },
      now: () => 1_700_000_000_000,
      pollIntervalMs: 60_000,
      log: () => {},
    })
    await poll.pollTick(['orca'])
    expect(seen).toHaveLength(1)
    expect(seen[0].room).toBe('orca')
    expect(seen[0].tickets.map((t) => t.identifier)).toEqual(['WAK-1', 'WAK-2'])
  })

  it('tick không ticket mới → KHÔNG gọi wake', async () => {
    const { createAutonomyPoll } = await import('./autonomy-poll.mjs')
    let wakes = 0
    const poll = createAutonomyPoll({
      readSettings: async () => ({
        enabled: true,
        taskSource: { kind: 'linear', projectId: 'p', stateIds: ['st'] },
        maxConcurrent: 2, lastSeenIssueAt: null,
      }),
      fetchIssues: async () => [], // không issue mới
      enqueue: async () => null,
      countActive: async () => 0,
      writeSettings: async () => {},
      wake: async () => { wakes++ },
      now: () => 1_700_000_000_000,
      pollIntervalMs: 60_000,
      log: () => {},
    })
    await poll.pollTick(['orca'])
    expect(wakes).toBe(0)
  })
})

// HOI-26 — AUTONOMY MODE: gate lớn/nhỏ + fence + kill switch.
describe('autonomyBriefRules — gate lớn/nhỏ + fence + kill switch (HOI-26)', () => {
  it('phân loại rõ GATE NHỎ tự chốt và GATE LỚN phải hỏi CEO', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/GATE NHỎ.*tự chốt/is)
    expect(t).toMatch(/GATE LỚN[\s\S]*hỏi CEO/is)
    expect(t).toMatch(/scope ngoài mô tả issue/)
    expect(t).toMatch(/migration phá dữ liệu|secret/)
  })

  it('nêu đủ pipeline, fence 2-lần và kill switch "dừng"', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/reviewer độc lập/)
    expect(t).toMatch(/KHÔNG bao giờ tự merge/)
    expect(t).toMatch(/comment issue nguồn/)
    expect(t).toMatch(/verify-fail 2 LẦN cùng nguyên nhân/)
    expect(t).toMatch(/KILL SWITCH.*"dừng"/s)
  })
})

// HOI-42 — Speed mode việc nhỏ: captain tự làm không spawn, báo diff minh bạch.
describe('autonomyBriefRules — speed mode việc nhỏ (HOI-42)', () => {
  it('ngưỡng định lượng ≤5 phút + ≤3 file + không logic nghiệp vụ lớn', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/SPEED MODE/)
    expect(t).toMatch(/≤5 phút/)
    expect(t).toMatch(/≤3 file/)
    expect(t).toMatch(/logic nghiệp vụ lớn/)
  })

  it('tự làm không spawn + 1 tin báo minh bạch: việc + diff + test', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/TỰ LÀM NGAY[\s\S]*KHÔNG spawn worker/is)
    expect(t).toMatch(/việc gì \+ diff ngắn \+ test gì/)
  })

  it('phình giữa chừng → dừng tay, chuyển thành ticket + dispatch đúng quy trình', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/DỪNG tay, chuyển thành ticket/)
    expect(t).toMatch(/dispatch worker/)
  })

  it('không áp dụng cho ticket pipeline AUTONOMY', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/Không áp dụng cho ticket pipeline AUTONOMY/)
  })
})

// HOI-67 — prompt-master bắt buộc ở bước spawn captain headless: brief spawn
// nhúng autonomyBriefRules → rule phải nằm trong brief để captain headless luôn thấy.
describe('autonomyBriefRules — prompt-master bắt buộc viết brief/copy (HOI-67)', () => {
  it('nêu rõ BẮT BUỘC đọc skill prompt-master trước khi viết brief dispatch/copy', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/PROMPT-MASTER \(HOI-67\)/)
    expect(t).toMatch(/prompt-master/)
    expect(t).toMatch(/BẮT BUỘC/)
    expect(t).toMatch(/skills\/prompt-master\/SKILL\.md/)
  })

  it('phạm vi đúng: brief dispatch worker + nội dung copy — không lan việc khác', () => {
    const t = autonomyBriefRules()
    expect(t).toMatch(/brief dispatch worker/)
    expect(t).toMatch(/copy/)
  })
})

describe('isKillSwitchMessage — khớp đầy đủ, không nuốt tin thường', () => {
  it('"dừng" đúng chuỗi sau trim/lowercase → true', () => {
    expect(isKillSwitchMessage('dừng')).toBe(true)
    expect(isKillSwitchMessage('  DỪNG  ')).toBe(true)
    expect(isKillSwitchMessage('Dừng')).toBe(true)
  })

  it('tin có thêm chữ khác → false (không kích oan)', () => {
    expect(isKillSwitchMessage('dừng lại đi')).toBe(false)
    expect(isKillSwitchMessage('dừng cái đã rồi nói tiếp')).toBe(false)
    expect(isKillSwitchMessage('')).toBe(false)
    expect(isKillSwitchMessage(undefined)).toBe(false)
    expect(isKillSwitchMessage(123)).toBe(false)
  })
})
