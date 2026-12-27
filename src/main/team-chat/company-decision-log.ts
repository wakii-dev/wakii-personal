// BO-014 — decision log (plan line 1539). KHÔNG bảng mới —
// company_audit_events subject_type='decision', action cột='decision.log',
// subject_id=correlationId (getDecisionLog là query có index),
// entry.action/rationale/source/confidence nằm trong after_json.
// Helpers chung ở lib/company-goal-shared.ts.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { assertNonEmpty, nextAuditAt } from './lib/company-goal-shared'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { DecisionLogEntry } from '../../shared/company/company-goal-types'

export type RecordDecisionInput = {
  correlationId: string
  actor: string
  action: string
  rationale: string
  source: string
  confidence: number
  beforeJson?: string | null
}

/** Decision log (line 1539) — 1 INSERT company_audit_events: action cột
 *  'decision.log', subject_type='decision', subject_id=correlationId,
 *  decisionId=event_id, semantics {action,rationale,source,confidence} trong
 *  after_json. confidence phải trong [0,1]. */
export function recordDecision(input: RecordDecisionInput): DecisionLogEntry {
  assertNonEmpty('correlationId', input.correlationId)
  assertNonEmpty('actor', input.actor)
  assertNonEmpty('action', input.action)
  assertNonEmpty('rationale', input.rationale)
  assertNonEmpty('source', input.source)
  if (
    typeof input.confidence !== 'number' ||
    !Number.isFinite(input.confidence) ||
    input.confidence < 0 ||
    input.confidence > 1
  ) {
    throw new Error('goals: confidence phải là số trong [0,1]')
  }
  const decisionId = createNonSecureContextUuid()
  const afterJson = JSON.stringify({
    action: input.action,
    rationale: input.rationale,
    source: input.source,
    confidence: input.confidence
  })
  let outcome: { kind: 'ok'; entry: DecisionLogEntry } | { kind: 'db'; message: string } | null =
    null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const createdAt = nextAuditAt()
      db.prepare(
        `INSERT INTO company_audit_events
           (event_id, actor, action, subject_type, subject_id, before_json, after_json, created_at)
         VALUES (?, ?, 'decision.log', 'decision', ?, ?, ?, ?)`
      ).run(
        decisionId,
        input.actor,
        input.correlationId,
        input.beforeJson ?? null,
        afterJson,
        createdAt
      )
      db.exec('COMMIT')
      outcome = {
        kind: 'ok',
        entry: {
          decisionId,
          correlationId: input.correlationId,
          actor: input.actor,
          action: input.action,
          rationale: input.rationale,
          source: input.source,
          confidence: input.confidence,
          beforeJson: input.beforeJson ?? null,
          afterJson,
          createdAt
        }
      }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // transaction đã rollback — bỏ qua
      }
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('goals: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as
    | { kind: 'ok'; entry: DecisionLogEntry }
    | { kind: 'db'; message: string }
  if (resolved.kind === 'db') {
    throw new Error(`goals: recordDecision FAIL — ${resolved.message}`)
  }
  return resolved.entry
}

function parseDecisionAfter(raw: unknown): {
  action: string
  rationale: string
  source: string
  confidence: number
} {
  const fallback = { action: 'decision.log', rationale: '', source: '', confidence: 0 }
  if (typeof raw !== 'string' || raw === '') {
    return fallback
  }
  try {
    return { ...fallback, ...(JSON.parse(raw) as Record<string, unknown>) } as typeof fallback
  } catch {
    return fallback
  }
}

/** Đọc decision log theo correlationId — ORDER BY created_at, event_id. */
export function getDecisionLog(correlationId: string): DecisionLogEntry[] {
  assertNonEmpty('correlationId', correlationId)
  type AuditRow = {
    event_id: unknown
    actor: unknown
    subject_id: unknown
    before_json: unknown
    after_json: unknown
    created_at: unknown
  }
  const rows = (withTeamDbVal(
    (db: TeamDb) =>
      db
        .prepare(
          `SELECT event_id, actor, subject_id, before_json, after_json, created_at
             FROM company_audit_events
            WHERE subject_type = 'decision' AND subject_id = ?
            ORDER BY created_at, event_id`
        )
        .all(correlationId) as AuditRow[],
    []
  ) ?? []) as AuditRow[]
  return rows.map((row) => {
    const sem = parseDecisionAfter(row.after_json)
    return {
      decisionId: String(row.event_id),
      correlationId: String(row.subject_id),
      actor: String(row.actor),
      action: sem.action,
      rationale: sem.rationale,
      source: sem.source,
      confidence: sem.confidence,
      beforeJson:
        row.before_json === null || row.before_json === undefined ? null : String(row.before_json),
      afterJson:
        row.after_json === null || row.after_json === undefined ? null : String(row.after_json),
      createdAt: Number(row.created_at)
    }
  })
}
