// BO-011 — Approval service (plan §17.2, §17.4). Fence: ApprovalService KHÔNG
// thực thi action được duyệt (plan §16.2) — caller đọc record rồi tự đi
// authorize lại. Decision pending → approved/denied MỘT LẦN (chặn re-decide);
// separation of duties: approver ≠ requester. Mỗi mutation + audit ATOMIC.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { listAuditEvents } from './company-bot-registry'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  ApprovalRecord,
  ApprovalDecision,
  RequestApprovalInput,
  RecordApprovalDecisionInput
} from '../../shared/company/company-policy-types'

type MutationOutcome =
  | { kind: 'ok'; record: ApprovalRecord }
  | { kind: 'missing'; approvalId: string }
  | { kind: 'db' }

function assertNonEmpty(field: string, value: string): void {
  if (!value || !value.trim()) {
    throw new Error(`approvals: ${field} bắt buộc không rỗng`)
  }
}

function rowToApproval(row: Record<string, unknown>): ApprovalRecord {
  return {
    approvalId: String(row.approval_id),
    requester: String(row.requester),
    action: String(row.action),
    resource: String(row.resource),
    decision: row.decision as ApprovalDecision,
    approver: row.approver === null || row.approver === undefined ? null : String(row.approver),
    reason: row.reason === null || row.reason === undefined ? null : String(row.reason),
    evidenceRef:
      row.evidence_ref === null || row.evidence_ref === undefined ? null : String(row.evidence_ref),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function insertAuditEvent(
  db: TeamDb,
  actor: string,
  action: string,
  subjectId: string,
  beforeJson: string | null,
  afterJson: string | null,
  now: number
): void {
  db.prepare(
    `INSERT INTO company_audit_events
       (event_id, actor, action, subject_type, subject_id, before_json, after_json, created_at)
     VALUES (?, ?, ?, 'approval', ?, ?, ?, ?)`
  ).run(createNonSecureContextUuid(), actor, action, subjectId, beforeJson, afterJson, now)
}

export function requestApproval(input: RequestApprovalInput): ApprovalRecord {
  assertNonEmpty('requester', input.requester)
  assertNonEmpty('action', input.action)
  assertNonEmpty('resource', input.resource)
  assertNonEmpty('actor', input.actor)

  const now = Date.now()
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const approvalId = createNonSecureContextUuid()
      db.prepare(
        `INSERT INTO company_approvals
           (approval_id, requester, action, resource, decision, approver, reason, evidence_ref, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'pending', NULL, ?, NULL, ?, ?)`
      ).run(
        approvalId,
        input.requester,
        input.action,
        input.resource,
        input.reason ?? null,
        now,
        now
      )
      const row = db
        .prepare('SELECT * FROM company_approvals WHERE approval_id = ?')
        .get(approvalId) as Record<string, unknown>
      const record = rowToApproval(row)
      insertAuditEvent(
        db,
        input.actor,
        'approval.requested',
        approvalId,
        null,
        JSON.stringify(record),
        now
      )
      db.exec('COMMIT')
      outcome = { kind: 'ok', record }
    } catch {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* đã rollback */
      }
      outcome = { kind: 'db' }
    }
    return true
  }, false)
  if (outcome === null) {
    throw new Error('approvals: ghi FAIL — team-chat DB không mở được')
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'db') {
    throw new Error(`approvals: request cho ${input.requester}/${input.action} FAIL (DB)`)
  }
  return (resolved as { kind: 'ok'; record: ApprovalRecord }).record
}

export function recordDecision(input: RecordApprovalDecisionInput): ApprovalRecord {
  assertNonEmpty('approvalId', input.approvalId)
  assertNonEmpty('approver', input.approver)
  assertNonEmpty('actor', input.actor)
  if (input.decision !== 'approved' && input.decision !== 'denied') {
    throw new Error(`approvals: decision phải 'approved' hoặc 'denied' (nhận '${input.decision}')`)
  }

  let outcome: MutationOutcome | null = null
  let alreadyDecided: string | null = null
  let selfApprove: string | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const existing = db
        .prepare('SELECT * FROM company_approvals WHERE approval_id = ?')
        .get(input.approvalId) as Record<string, unknown> | undefined
      if (!existing) {
        outcome = { kind: 'missing', approvalId: input.approvalId }
      } else if (existing.decision !== 'pending') {
        alreadyDecided = String(existing.decision)
      } else if (String(existing.requester) === input.approver) {
        selfApprove = input.approver
      } else {
        const before = rowToApproval(existing)
        const now = Date.now()
        db.prepare(
          'UPDATE company_approvals SET decision = ?, approver = ?, evidence_ref = ?, updated_at = ? WHERE approval_id = ?'
        ).run(input.decision, input.approver, input.evidenceRef ?? null, now, input.approvalId)
        const row = db
          .prepare('SELECT * FROM company_approvals WHERE approval_id = ?')
          .get(input.approvalId) as Record<string, unknown>
        const after = rowToApproval(row)
        insertAuditEvent(
          db,
          input.actor,
          'approval.decided',
          input.approvalId,
          JSON.stringify(before),
          JSON.stringify(after),
          now
        )
        outcome = { kind: 'ok', record: after }
      }
      db.exec('COMMIT')
    } catch {
      try {
        db.exec('ROLLBACK')
      } catch {
        /* đã rollback */
      }
      outcome = { kind: 'db' }
    }
    return true
  }, false)
  if (alreadyDecided !== null) {
    throw new Error(`approvals: ${input.approvalId} đã có quyết định ${alreadyDecided}`)
  }
  if (selfApprove !== null) {
    throw new Error(
      `approvals: ${selfApprove} không tự duyệt yêu cầu của chính mình (separation of duties §17.4)`
    )
  }
  if (outcome === null) {
    throw new Error('approvals: ghi FAIL — team-chat DB không mở được')
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`approvals: approval ${input.approvalId} không tồn tại`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`approvals: quyết ${input.approvalId} FAIL (DB)`)
  }
  return resolved.record
}

export function getApproval(approvalId: string): ApprovalRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_approvals WHERE approval_id = ?')
      .get(approvalId) as Record<string, unknown> | undefined
    return row ? rowToApproval(row) : null
  }, null)
}

export type ListApprovalsFilter = {
  requester?: string
}

export function listApprovals(filter: ListApprovalsFilter = {}): ApprovalRecord[] {
  return withTeamDbVal((db: TeamDb) => {
    const where: string[] = []
    const params: (string | number)[] = []
    if (filter.requester !== undefined) {
      where.push('requester = ?')
      params.push(filter.requester)
    }
    const sql = `SELECT * FROM company_approvals${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at`
    const rows = db.prepare(sql).all(...params) as Record<string, unknown>[]
    return rows.map(rowToApproval)
  }, [])
}

export { listAuditEvents }
