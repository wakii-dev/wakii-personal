// BO-015 acceptance tests — Performance + Learning registry (plan §3.2, §9,
// P5 exit line 614). recordPerformance fence §9 denominator > 0 + audit
// ATOMIC 1 event/mutation; rankBots theo rate value/denominator gom theo bot
// (CẤM raw count); recordLearning outcome 3 giá trị; persistence qua reopen
// DB (initTeamDb connection mới).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { withTeamDbVal } from './lib/team-db.mjs'
import type {
  RecordPerformanceInput,
  LearningOutcome
} from '../../shared/company/company-performance-types'

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

// DB test dùng chung với suite khác — dọn bảng company_* trước mỗi test theo
// thứ tự FK (bảng BO-015 không FK nhưng dọn trước bảng có FK parent).
beforeEach(() => {
  withTeamDbVal((db) => {
    db.prepare('DELETE FROM company_learning_entries').run()
    db.prepare('DELETE FROM company_performance_records').run()
    db.prepare('DELETE FROM company_risks').run()
    db.prepare('DELETE FROM company_knowledge_artifacts').run()
    db.prepare('DELETE FROM company_squad_members').run()
    db.prepare('DELETE FROM company_squads').run()
    db.prepare('DELETE FROM company_permission_grants').run()
    db.prepare('DELETE FROM company_approvals').run()
    db.prepare('DELETE FROM company_capabilities').run()
    db.prepare('DELETE FROM company_bot_skills').run()
    db.prepare('DELETE FROM company_position_assignments').run()
    db.prepare('DELETE FROM company_memberships').run()
    db.prepare('DELETE FROM company_positions').run()
    db.prepare('DELETE FROM company_departments').run()
    db.prepare('DELETE FROM company_bot_registry').run()
    db.prepare('DELETE FROM company_audit_events').run()
    return true
  }, false)
})

/** Đếm toàn bộ audit events — đo "audit tăng đúng 1" (atomic, không rò). */
function auditCount(): number {
  return withTeamDbVal((db) => {
    const row = db.prepare('SELECT COUNT(*) AS n FROM company_audit_events').get() as { n: unknown }
    return Number(row?.n ?? 0)
  }, 0)
}

/** created_at dùng Date.now() — sleep 2ms để 2 record liên tiếp có mốc khác
 *  nhau, ORDER BY created_at đo được thật (không rơi vào tie-break id ngẫu nhiên). */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function perfInput(overrides: Partial<RecordPerformanceInput> = {}): RecordPerformanceInput {
  return {
    botId: 'bot-a',
    period: '2026-W50',
    metric: 'tasks_completed',
    value: 8,
    denominator: 10,
    timeWindow: 'weekly',
    source: 'dispatch',
    evidenceRef: 'task_evidence://t1',
    actor: 'captain',
    ...overrides
  }
}

describe('Performance — recordPerformance', () => {
  it('happy → record đủ trường + audit performance.record tăng đúng 1 (atomic)', async () => {
    const svc = await import('./company-performance')
    const reg = await import('./company-bot-registry')
    const before = auditCount()
    const rec = svc.recordPerformance(perfInput())
    expect(rec.performanceId).toBeTruthy()
    expect(rec.botId).toBe('bot-a')
    expect(rec.period).toBe('2026-W50')
    expect(rec.metric).toBe('tasks_completed')
    expect(rec.value).toBe(8)
    expect(rec.denominator).toBe(10)
    expect(rec.timeWindow).toBe('weekly')
    expect(rec.source).toBe('dispatch')
    expect(rec.evidenceRef).toBe('task_evidence://t1')
    expect(rec.createdAt).toBeGreaterThan(0)
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('performance', rec.performanceId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('performance.record')
    expect(events[0].subjectType).toBe('performance')
    expect(events[0].beforeJson).toBeNull()
    expect(JSON.parse(events[0].afterJson ?? '{}').metric).toBe('tasks_completed')
  })

  it('persist qua reopen DB — connection mới đọc lại đúng row', async () => {
    const svc = await import('./company-performance')
    const { initTeamDb } = await import('./lib/team-db.mjs')
    const rec = svc.recordPerformance(perfInput({ evidenceRef: 'task_evidence://persist' }))
    const db2 = initTeamDb()
    try {
      const row = db2
        .prepare('SELECT * FROM company_performance_records WHERE performance_id = ?')
        .get(rec.performanceId) as Record<string, unknown> | undefined
      expect(row).toBeDefined()
      expect(String(row?.evidence_ref)).toBe('task_evidence://persist')
      expect(Number(row?.denominator)).toBe(10)
    } finally {
      db2.close()
    }
  })

  it('validate rỗng / denominator ≤ 0 / value không hữu hạn → throw', async () => {
    const svc = await import('./company-performance')
    expect(() => svc.recordPerformance(perfInput({ botId: ' ' }))).toThrow(/botId/)
    expect(() => svc.recordPerformance(perfInput({ period: '' }))).toThrow(/period/)
    expect(() => svc.recordPerformance(perfInput({ metric: ' ' }))).toThrow(/metric/)
    expect(() => svc.recordPerformance(perfInput({ timeWindow: '' }))).toThrow(/timeWindow/)
    expect(() => svc.recordPerformance(perfInput({ source: '' }))).toThrow(/source/)
    expect(() => svc.recordPerformance(perfInput({ evidenceRef: ' ' }))).toThrow(/evidenceRef/)
    expect(() => svc.recordPerformance(perfInput({ actor: '' }))).toThrow(/actor/)
    expect(() => svc.recordPerformance(perfInput({ denominator: 0 }))).toThrow(/denominator/)
    expect(() => svc.recordPerformance(perfInput({ denominator: -1 }))).toThrow(/denominator/)
    expect(() => svc.recordPerformance(perfInput({ value: Number.NaN }))).toThrow(/value/)
    expect(() => svc.recordPerformance(perfInput({ value: Number.POSITIVE_INFINITY }))).toThrow(
      /value/
    )
    expect(auditCount()).toBe(0)
  })
})

describe('Performance — getPerformance + listPerformance', () => {
  it('getPerformance: tìm thấy → roundtrip bằng record; không thấy → null', async () => {
    const svc = await import('./company-performance')
    const rec = svc.recordPerformance(perfInput())
    expect(svc.getPerformance(rec.performanceId)).toEqual(rec)
    expect(svc.getPerformance('no-such-id')).toBeNull()
  })

  it('listPerformance filter botId / period / metric / kết hợp; ORDER BY created_at', async () => {
    const svc = await import('./company-performance')
    const r1 = svc.recordPerformance(perfInput())
    await sleep(2)
    const r2 = svc.recordPerformance(perfInput({ botId: 'bot-b', period: '2026-W51' }))
    await sleep(2)
    const r3 = svc.recordPerformance(
      perfInput({ botId: 'bot-a', period: '2026-W51', metric: 'reviews_done' })
    )
    expect(svc.listPerformance()).toEqual([r1, r2, r3])
    expect(svc.listPerformance({ botId: 'bot-a' })).toEqual([r1, r3])
    expect(svc.listPerformance({ period: '2026-W51' })).toEqual([r2, r3])
    expect(svc.listPerformance({ metric: 'reviews_done' })).toEqual([r3])
    expect(svc.listPerformance({ botId: 'bot-b', period: '2026-W51' })).toEqual([r2])
    expect(svc.listPerformance({ botId: 'ghost' })).toEqual([])
  })
})

describe('Performance — rankBots (fence §9: rate, không raw count)', () => {
  it('gom record theo bot, rate = Σvalue/Σdenominator DESC; evidenceRef record mới nhất', async () => {
    const svc = await import('./company-performance')
    // botA: 2 record 4/8 + 2/4 → 6/12 = 0.5; botB: 1 record 9/10 = 0.9
    const a1 = svc.recordPerformance(
      perfInput({ botId: 'bot-a', value: 4, denominator: 8, evidenceRef: 'task_evidence://a1' })
    )
    await sleep(2)
    svc.recordPerformance(
      perfInput({ botId: 'bot-b', value: 9, denominator: 10, evidenceRef: 'task_evidence://b1' })
    )
    await sleep(2)
    const a2 = svc.recordPerformance(
      perfInput({ botId: 'bot-a', value: 2, denominator: 4, evidenceRef: 'task_evidence://a2' })
    )
    const ranked = svc.rankBots('2026-W50', 'tasks_completed')
    expect(ranked).toHaveLength(2)
    expect(ranked[0]).toEqual({
      botId: 'bot-b',
      value: 9,
      denominator: 10,
      rate: 0.9,
      evidenceRef: 'task_evidence://b1'
    })
    expect(ranked[1]).toEqual({
      botId: 'bot-a',
      value: 6,
      denominator: 12,
      rate: 0.5,
      evidenceRef: 'task_evidence://a2'
    })
    expect(a1.createdAt).toBeLessThanOrEqual(a2.createdAt)
    // period/metric khác không lọt
    svc.recordPerformance(
      perfInput({ botId: 'bot-c', period: '2026-W51', value: 100, denominator: 100 })
    )
    expect(svc.rankBots('2026-W50', 'tasks_completed')).toHaveLength(2)
    expect(svc.rankBots('2026-W51', 'tasks_completed')).toHaveLength(1)
    expect(svc.rankBots('2026-W50', 'reviews_done')).toEqual([])
  })

  it('rate hòa → sort phụ botId asc; period/metric rỗng → throw', async () => {
    const svc = await import('./company-performance')
    svc.recordPerformance(perfInput({ botId: 'bot-z', value: 1, denominator: 2 }))
    svc.recordPerformance(perfInput({ botId: 'bot-m', value: 5, denominator: 10 }))
    const ranked = svc.rankBots('2026-W50', 'tasks_completed')
    expect(ranked.map((r) => r.botId)).toEqual(['bot-m', 'bot-z'])
    expect(() => svc.rankBots(' ', 'tasks_completed')).toThrow(/period/)
    expect(() => svc.rankBots('2026-W50', '')).toThrow(/metric/)
  })
})

describe('Performance — recordLearning + listLearning', () => {
  it('happy: outcome lesson, correlationId null ok + audit learning.record tăng 1', async () => {
    const svc = await import('./company-performance')
    const reg = await import('./company-bot-registry')
    const before = auditCount()
    const entry = svc.recordLearning({
      botId: 'bot-a',
      topic: 'gate-flow',
      outcome: 'lesson',
      summary: 'gate receipt trôi khỏi last-5',
      evidenceRef: 'memory://gate-quirks',
      actor: 'bot-a'
    })
    expect(entry.learningId).toBeTruthy()
    expect(entry.correlationId).toBeNull()
    expect(entry.outcome).toBe('lesson')
    expect(auditCount()).toBe(before + 1)
    const events = reg.listAuditEvents('learning', entry.learningId)
    expect(events).toHaveLength(1)
    expect(events[0].action).toBe('learning.record')
    expect(events[0].subjectType).toBe('learning')
  })

  it('correlationId truyền vào → giữ nguyên; outcome hợp lệ cả 3', async () => {
    const svc = await import('./company-performance')
    for (const outcome of ['success', 'failure', 'lesson'] as const) {
      const entry = svc.recordLearning({
        botId: 'bot-a',
        topic: 't',
        outcome,
        summary: 's',
        evidenceRef: 'e',
        correlationId: 'corr-1',
        actor: 'bot-a'
      })
      expect(entry.outcome).toBe(outcome)
      expect(entry.correlationId).toBe('corr-1')
    }
  })

  it('validate: rỗng + outcome lạ → throw, không ghi audit', async () => {
    const svc = await import('./company-performance')
    expect(() =>
      svc.recordLearning({
        botId: ' ',
        topic: 't',
        outcome: 'lesson',
        summary: 's',
        evidenceRef: 'e',
        actor: 'a'
      })
    ).toThrow(/botId/)
    expect(() =>
      svc.recordLearning({
        botId: 'b',
        topic: '',
        outcome: 'lesson',
        summary: 's',
        evidenceRef: 'e',
        actor: 'a'
      })
    ).toThrow(/topic/)
    expect(() =>
      svc.recordLearning({
        botId: 'b',
        topic: 't',
        outcome: 'lesson',
        summary: ' ',
        evidenceRef: 'e',
        actor: 'a'
      })
    ).toThrow(/summary/)
    expect(() =>
      svc.recordLearning({
        botId: 'b',
        topic: 't',
        outcome: 'lesson',
        summary: 's',
        evidenceRef: '',
        actor: 'a'
      })
    ).toThrow(/evidenceRef/)
    expect(() =>
      svc.recordLearning({
        botId: 'b',
        topic: 't',
        outcome: 'lesson',
        summary: 's',
        evidenceRef: 'e',
        actor: ' '
      })
    ).toThrow(/actor/)
    expect(() =>
      svc.recordLearning({
        botId: 'b',
        topic: 't',
        outcome: 'epiphany' as LearningOutcome,
        summary: 's',
        evidenceRef: 'e',
        actor: 'a'
      })
    ).toThrow(/outcome/)
    expect(auditCount()).toBe(0)
  })

  it('listLearning filter botId / correlationId', async () => {
    const svc = await import('./company-performance')
    const e1 = svc.recordLearning({
      botId: 'bot-a',
      topic: 't1',
      outcome: 'success',
      summary: 's',
      evidenceRef: 'e',
      correlationId: 'corr-1',
      actor: 'a'
    })
    const e2 = svc.recordLearning({
      botId: 'bot-b',
      topic: 't2',
      outcome: 'failure',
      summary: 's',
      evidenceRef: 'e',
      correlationId: 'corr-2',
      actor: 'a'
    })
    const e3 = svc.recordLearning({
      botId: 'bot-a',
      topic: 't3',
      outcome: 'lesson',
      summary: 's',
      evidenceRef: 'e',
      actor: 'a'
    })
    const all = svc.listLearning()
    expect(all).toHaveLength(3)
    expect(all).toContainEqual(e1)
    expect(all).toContainEqual(e2)
    expect(all).toContainEqual(e3)
    expect(svc.listLearning({ botId: 'bot-a' })).toContainEqual(e1)
    expect(svc.listLearning({ botId: 'bot-a' })).toContainEqual(e3)
    expect(svc.listLearning({ correlationId: 'corr-2' })).toContainEqual(e2)
    expect(svc.listLearning({ correlationId: 'none' })).toEqual([])
  })
})
