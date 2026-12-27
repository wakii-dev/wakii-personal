// BO-015 — Performance + learning registry (plan §3.2, §9, P5 exit line 614).
// Ghi/Xoá chỉ qua service này (mutation atomic 1 audit/mutation, throw NGOÀI
// withTeamDbVal). Fence §9: xếp hạng bot theo RATE value/denominator — CẤM raw
// count đơn lẻ; denominator bắt buộc > 0 ngay lúc ghi.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { insertAuditEvent } from './lib/company-goal-shared'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  PerformanceRecord,
  RecordPerformanceInput,
  PerformanceFilter,
  RankedBot,
  LearningEntry,
  RecordLearningInput,
  LearningOutcome
} from '../../shared/company/company-performance-types'

const LEARNING_OUTCOMES: LearningOutcome[] = ['success', 'failure', 'lesson']

type MutationOutcome<T> = { kind: 'ok'; record: T } | { kind: 'db' }

// Prefix domain riêng (pattern company-approval) — KHÔNG dùng assertNonEmpty
// chung company-goal-shared (prefix 'goals:' cứng).
function assertNonEmpty(field: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`performance: ${field} không được rỗng`)
  }
  return value
}

function rowToPerformance(row: Record<string, unknown>): PerformanceRecord {
  return {
    performanceId: String(row.performance_id),
    botId: String(row.bot_id),
    period: String(row.period),
    metric: String(row.metric),
    value: Number(row.value),
    denominator: Number(row.denominator),
    timeWindow: String(row.time_window),
    source: String(row.source),
    evidenceRef: String(row.evidence_ref),
    createdAt: Number(row.created_at)
  }
}

function rowToLearning(row: Record<string, unknown>): LearningEntry {
  return {
    learningId: String(row.learning_id),
    botId: String(row.bot_id),
    correlationId:
      row.correlation_id === null || row.correlation_id === undefined
        ? null
        : String(row.correlation_id),
    topic: String(row.topic),
    outcome: String(row.outcome) as LearningEntry['outcome'],
    summary: String(row.summary),
    evidenceRef: String(row.evidence_ref),
    createdAt: Number(row.created_at)
  }
}

/** Ghi performance record + audit 'performance.record' (atomic). Fence §9:
 *  denominator > 0 bắt buộc — rank tính rate, không raw count. */
export function recordPerformance(input: RecordPerformanceInput): PerformanceRecord {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('period', input.period)
  assertNonEmpty('metric', input.metric)
  assertNonEmpty('timeWindow', input.timeWindow)
  assertNonEmpty('source', input.source)
  assertNonEmpty('evidenceRef', input.evidenceRef)
  assertNonEmpty('actor', input.actor)
  if (typeof input.value !== 'number' || !Number.isFinite(input.value)) {
    throw new Error('performance: value phải là số hữu hạn')
  }
  if (typeof input.denominator !== 'number' || !(input.denominator > 0)) {
    throw new Error('performance: denominator phải > 0 (fence §9 — rank theo rate)')
  }
  const record: PerformanceRecord = {
    performanceId: createNonSecureContextUuid(),
    botId: input.botId,
    period: input.period,
    metric: input.metric,
    value: input.value,
    denominator: input.denominator,
    timeWindow: input.timeWindow,
    source: input.source,
    evidenceRef: input.evidenceRef,
    createdAt: Date.now()
  }
  let outcome: MutationOutcome<PerformanceRecord> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO company_performance_records
           (performance_id, bot_id, period, metric, value, denominator, time_window, source, evidence_ref, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.performanceId,
        record.botId,
        record.period,
        record.metric,
        record.value,
        record.denominator,
        record.timeWindow,
        record.source,
        record.evidenceRef,
        record.createdAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'performance.record',
        subjectType: 'performance',
        subjectId: record.performanceId,
        beforeJson: null,
        afterJson: JSON.stringify(record)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record }
    } catch {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* connection đã chết — bỏ qua */
      }
      outcome = { kind: 'db' }
    }
    return true
  }, false)
  if (outcome === null) {
    throw new Error(
      'performance: recordPerformance FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as MutationOutcome<PerformanceRecord>
  if (resolved.kind === 'db') {
    throw new Error('performance: recordPerformance FAIL — DB write lỗi (đã ROLLBACK)')
  }
  return resolved.record
}

export function getPerformance(performanceId: string): PerformanceRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_performance_records WHERE performance_id = ?')
      .get(performanceId) as Record<string, unknown> | undefined
    return row ? rowToPerformance(row) : null
  }, null)
}

export function listPerformance(filter: PerformanceFilter = {}): PerformanceRecord[] {
  const clauses: string[] = []
  const args: (string | number)[] = []
  if (filter.botId !== undefined) {
    clauses.push('bot_id = ?')
    args.push(filter.botId)
  }
  if (filter.period !== undefined) {
    clauses.push('period = ?')
    args.push(filter.period)
  }
  if (filter.metric !== undefined) {
    clauses.push('metric = ?')
    args.push(filter.metric)
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  return withTeamDbVal((db: TeamDb) => {
    const rows = db
      .prepare(
        `SELECT * FROM company_performance_records ${where} ORDER BY created_at, performance_id`
      )
      .all(...args) as Record<string, unknown>[]
    return rows.map(rowToPerformance)
  }, [])
}

/** Rank bot trong 1 period+metric: gom record theo bot (cộng value +
 *  denominator qua các record), rate = value/denominator, sort rate DESC,
 *  evidenceRef = record MỚI NHẤT của bot (§9). */
export function rankBots(period: string, metric: string): RankedBot[] {
  assertNonEmpty('period', period)
  assertNonEmpty('metric', metric)
  return withTeamDbVal((db: TeamDb) => {
    const rows = db
      .prepare(
        `SELECT bot_id, value, denominator, evidence_ref FROM company_performance_records
         WHERE period = ? AND metric = ? ORDER BY created_at, performance_id`
      )
      .all(period, metric) as {
      bot_id: unknown
      value: unknown
      denominator: unknown
      evidence_ref: unknown
    }[]
    const byBot = new Map<string, { value: number; denominator: number; evidenceRef: string }>()
    for (const row of rows) {
      const botId = String(row.bot_id)
      const prev = byBot.get(botId) ?? {
        value: 0,
        denominator: 0,
        evidenceRef: String(row.evidence_ref)
      }
      prev.value += Number(row.value)
      prev.denominator += Number(row.denominator)
      prev.evidenceRef = String(row.evidence_ref)
      byBot.set(botId, prev)
    }
    return [...byBot.entries()]
      .map(([botId, agg]) => ({ botId, ...agg, rate: agg.value / agg.denominator }))
      .sort((a, b) => b.rate - a.rate || a.botId.localeCompare(b.botId))
  }, [])
}

/** Ghi learning entry + audit 'learning.record' (atomic). outcome ∈
 *  success|failure|lesson; correlationId optional (P5 traceability line 614). */
export function recordLearning(input: RecordLearningInput): LearningEntry {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('topic', input.topic)
  assertNonEmpty('summary', input.summary)
  assertNonEmpty('evidenceRef', input.evidenceRef)
  assertNonEmpty('actor', input.actor)
  if (!LEARNING_OUTCOMES.includes(input.outcome)) {
    throw new Error(
      `performance: outcome '${input.outcome}' không hợp lệ (chỉ ${LEARNING_OUTCOMES.join('|')})`
    )
  }
  const entry: LearningEntry = {
    learningId: createNonSecureContextUuid(),
    botId: input.botId,
    correlationId: input.correlationId ?? null,
    topic: input.topic,
    outcome: input.outcome,
    summary: input.summary,
    evidenceRef: input.evidenceRef,
    createdAt: Date.now()
  }
  let outcome: MutationOutcome<LearningEntry> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO company_learning_entries
           (learning_id, bot_id, correlation_id, topic, outcome, summary, evidence_ref, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        entry.learningId,
        entry.botId,
        entry.correlationId,
        entry.topic,
        entry.outcome,
        entry.summary,
        entry.evidenceRef,
        entry.createdAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'learning.record',
        subjectType: 'learning',
        subjectId: entry.learningId,
        beforeJson: null,
        afterJson: JSON.stringify(entry)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: entry }
    } catch {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* connection đã chết — bỏ qua */
      }
      outcome = { kind: 'db' }
    }
    return true
  }, false)
  if (outcome === null) {
    throw new Error(
      'performance: recordLearning FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as MutationOutcome<LearningEntry>
  if (resolved.kind === 'db') {
    throw new Error('performance: recordLearning FAIL — DB write lỗi (đã ROLLBACK)')
  }
  return resolved.record
}

export function listLearning(
  filter: { botId?: string; correlationId?: string } = {}
): LearningEntry[] {
  const clauses: string[] = []
  const args: (string | number)[] = []
  if (filter.botId !== undefined) {
    clauses.push('bot_id = ?')
    args.push(filter.botId)
  }
  if (filter.correlationId !== undefined) {
    clauses.push('correlation_id = ?')
    args.push(filter.correlationId)
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  return withTeamDbVal((db: TeamDb) => {
    const rows = db
      .prepare(`SELECT * FROM company_learning_entries ${where} ORDER BY created_at, learning_id`)
      .all(...args) as Record<string, unknown>[]
    return rows.map(rowToLearning)
  }, [])
}
