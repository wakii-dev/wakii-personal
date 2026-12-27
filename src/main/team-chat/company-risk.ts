// BO-015 — Risk registry (plan §27.1). Tách khỏi company-knowledge (max-lines
// 320 hiệu dụng). Mutation atomic 1 audit/mutation, throw NGOÀI withTeamDbVal.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { insertAuditEvent } from './lib/company-goal-shared'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  RiskSeverity,
  RiskStatus,
  RiskRecord,
  OpenRiskInput
} from '../../shared/company/company-knowledge-types'

const RISK_SEVERITIES: RiskSeverity[] = ['critical', 'high', 'medium', 'low']
const RISK_STATUSES: RiskStatus[] = ['open', 'mitigated', 'closed']

type MutationOutcome<T> =
  | { kind: 'ok'; record: T }
  | { kind: 'missing'; message: string }
  | { kind: 'db' }

// Prefix domain riêng (pattern company-approval) — KHÔNG dùng assertNonEmpty
// chung company-goal-shared (prefix 'goals:' cứng).
function assertNonEmpty(field: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`risk: ${field} không được rỗng`)
  }
  return value
}

function assertOneOf(field: string, value: string, allowed: string[]): string {
  if (!allowed.includes(value)) {
    throw new Error(`risk: ${field} '${value}' không hợp lệ (chỉ ${allowed.join('|')})`)
  }
  return value
}

function rowToRisk(row: Record<string, unknown>): RiskRecord {
  return {
    riskId: String(row.risk_id),
    title: String(row.title),
    severity: String(row.severity) as RiskSeverity,
    status: String(row.status) as RiskStatus,
    linkedGoalId:
      row.linked_goal_id === null || row.linked_goal_id === undefined
        ? null
        : String(row.linked_goal_id),
    linkedProjectId:
      row.linked_project_id === null || row.linked_project_id === undefined
        ? null
        : String(row.linked_project_id),
    ownerBotId: String(row.owner_bot_id),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    closedAt: row.closed_at === null || row.closed_at === undefined ? null : Number(row.closed_at)
  }
}

function resolveOutcome<T>(outcome: MutationOutcome<T> | null, op: string): T {
  if (outcome === null) {
    throw new Error(`risk: ${op} FAIL — team-chat DB không mở được (thấy log [team-db])`)
  }
  if (outcome.kind === 'missing') {
    throw new Error(outcome.message)
  }
  if (outcome.kind === 'db') {
    throw new Error(`risk: ${op} FAIL — DB write lỗi (đã ROLLBACK)`)
  }
  return outcome.record
}

/** Mở risk mới: status='open', closedAt=null. Audit 'risk.open' (atomic). */
export function openRisk(input: OpenRiskInput): RiskRecord {
  assertNonEmpty('title', input.title)
  assertOneOf('severity', assertNonEmpty('severity', input.severity), RISK_SEVERITIES)
  assertNonEmpty('ownerBotId', input.ownerBotId)
  assertNonEmpty('actor', input.actor)
  const now = Date.now()
  const risk: RiskRecord = {
    riskId: createNonSecureContextUuid(),
    title: input.title,
    severity: input.severity,
    status: 'open',
    linkedGoalId: input.linkedGoalId ?? null,
    linkedProjectId: input.linkedProjectId ?? null,
    ownerBotId: input.ownerBotId,
    createdAt: now,
    updatedAt: now,
    closedAt: null
  }
  let outcome: MutationOutcome<RiskRecord> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO company_risks
           (risk_id, title, severity, status, linked_goal_id, linked_project_id, owner_bot_id, created_at, updated_at, closed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        risk.riskId,
        risk.title,
        risk.severity,
        risk.status,
        risk.linkedGoalId,
        risk.linkedProjectId,
        risk.ownerBotId,
        risk.createdAt,
        risk.updatedAt,
        risk.closedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'risk.open',
        subjectType: 'risk',
        subjectId: risk.riskId,
        beforeJson: null,
        afterJson: JSON.stringify(risk)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: risk }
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
  return resolveOutcome(outcome, 'openRisk')
}

/** Chuyển status risk (open→mitigated→closed). 'closed' là trạng thái cuối —
 *  KHÔNG chuyển tiếp từ closed. closed → closedAt=now. Audit 'risk.update'
 *  (atomic, before/after). */
export function updateRisk(riskId: string, status: RiskStatus, actor: string): RiskRecord {
  assertNonEmpty('riskId', riskId)
  assertNonEmpty('actor', actor)
  assertOneOf('status', assertNonEmpty('status', status), RISK_STATUSES)
  let outcome: MutationOutcome<RiskRecord> | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db.prepare('SELECT * FROM company_risks WHERE risk_id = ?').get(riskId) as
        | Record<string, unknown>
        | undefined
      if (!row) {
        throw new Error(`risk: updateRisk — risk '${riskId}' không tồn tại`)
      }
      const old = rowToRisk(row)
      if (old.status === 'closed') {
        throw new Error(`risk: updateRisk — risk '${riskId}' đã closed, không chuyển tiếp được`)
      }
      const now = Date.now()
      const updated: RiskRecord = {
        ...old,
        status,
        updatedAt: now,
        closedAt: status === 'closed' ? now : old.closedAt
      }
      db.prepare(
        'UPDATE company_risks SET status = ?, updated_at = ?, closed_at = ? WHERE risk_id = ?'
      ).run(updated.status, updated.updatedAt, updated.closedAt, riskId)
      insertAuditEvent(db, {
        actor,
        action: 'risk.update',
        subjectType: 'risk',
        subjectId: riskId,
        beforeJson: JSON.stringify(old),
        afterJson: JSON.stringify(updated)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: updated }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* connection đã chết — bỏ qua */
      }
      const message = e instanceof Error ? e.message : String(e)
      outcome = message.startsWith('risk: updateRisk —')
        ? { kind: 'missing', message }
        : { kind: 'db' }
    }
    return true
  }, false)
  return resolveOutcome(outcome, 'updateRisk')
}

export function listRisks(
  filter: { status?: RiskStatus; severity?: RiskSeverity; linkedGoalId?: string } = {}
): RiskRecord[] {
  const clauses: string[] = []
  const args: (string | number)[] = []
  if (filter.status !== undefined) {
    clauses.push('status = ?')
    args.push(filter.status)
  }
  if (filter.severity !== undefined) {
    clauses.push('severity = ?')
    args.push(filter.severity)
  }
  if (filter.linkedGoalId !== undefined) {
    clauses.push('linked_goal_id = ?')
    args.push(filter.linkedGoalId)
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  return withTeamDbVal((db: TeamDb) => {
    const rows = db
      .prepare(`SELECT * FROM company_risks ${where} ORDER BY created_at, risk_id`)
      .all(...args) as Record<string, unknown>[]
    return rows.map(rowToRisk)
  }, [])
}
