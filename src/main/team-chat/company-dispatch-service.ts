// BO-003 — DispatchIntent service (plan §16.4): mutation chỉ qua các hàm dưới
// đây (không ai ghi dispatch_intents trực tiếp), mỗi mutation + 1 audit event
// ATOMIC trong cùng transaction (BEGIN/COMMIT — pattern company-org-service).
// Validate throw NGOÀI withTeamDbVal (val nuốt lỗi write — quy ước team-db).
// markDispatchIntentClaimed chỉ chuyển từ 'authorized' (lost race → outcome
// missing, intent mồ côi vẫn giữ làm audit trail).
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'
import type {
  DispatchIntent,
  DispatchIntentStatus
} from '../../shared/company/company-dispatch-types'

type IntentRow = {
  id: unknown
  actor_bot_id: unknown
  target_bot_id: unknown
  project_id: unknown
  squad_id: unknown
  ticket_id: unknown
  action: unknown
  resource_scope: unknown
  policy_version: unknown
  dependency_snapshot: unknown
  approval_id: unknown
  status: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToIntent(row: IntentRow): DispatchIntent {
  const n = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
  return {
    intentId: String(row.id),
    actorBotId: n(row.actor_bot_id),
    targetBotId: n(row.target_bot_id),
    projectId: n(row.project_id),
    squadId: n(row.squad_id),
    ticketId: String(row.ticket_id),
    action: String(row.action),
    resourceScope: String(row.resource_scope),
    policyVersion: String(row.policy_version),
    dependencySnapshot: String(row.dependency_snapshot),
    approvalId: n(row.approval_id),
    status: row.status as DispatchIntentStatus,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`dispatch_intents: ${field} bắt buộc không rỗng`)
  }
}

// Snapshot phải serialize được JSON — chuỗi hỏng phá audit trail.
function assertJsonSerializable(field: string, value: string): void {
  try {
    JSON.parse(value)
  } catch (e) {
    throw new Error(`dispatch_intents: ${field} phải là JSON string hợp lệ: ${String(e)}`)
  }
}

function insertAuditEvent(
  db: TeamDb,
  event: Omit<CompanyAuditEvent, 'eventId' | 'createdAt'>
): void {
  db.prepare(
    `INSERT INTO company_audit_events
       (event_id, actor, action, subject_type, subject_id, before_json, after_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    createNonSecureContextUuid(),
    event.actor,
    event.action,
    event.subjectType,
    event.subjectId,
    event.beforeJson,
    event.afterJson,
    Date.now()
  )
}

type IntentMutationOutcome =
  | { kind: 'ok'; record: DispatchIntent }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

export type CreateDispatchIntentInput = {
  ticketId: string
  action: string
  actorBotId?: string | null
  targetBotId?: string | null
  projectId?: string | null
  squadId?: string | null
  resourceScope?: string
  policyVersion: string
  dependencySnapshot: string
  approvalId?: string | null
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

type StatusAndAudit = {
  status: DispatchIntentStatus
  auditAction: string
  /** Nhét thêm vào after_json (vd reason khi denied). */
  afterExtra?: Record<string, unknown>
}

function insertDispatchIntent(
  input: CreateDispatchIntentInput,
  cfg: StatusAndAudit
): DispatchIntent {
  assertNonEmpty('ticket_id', input.ticketId)
  assertNonEmpty('action', input.action)
  assertNonEmpty('policy_version', input.policyVersion)
  assertJsonSerializable('dependency_snapshot', input.dependencySnapshot)
  const resourceScope = input.resourceScope ?? '[]'
  assertJsonSerializable('resource_scope', resourceScope)
  const now = Date.now()
  const record: DispatchIntent = {
    intentId: createNonSecureContextUuid(),
    actorBotId: input.actorBotId ?? null,
    targetBotId: input.targetBotId ?? null,
    projectId: input.projectId ?? null,
    squadId: input.squadId ?? null,
    ticketId: input.ticketId,
    action: input.action,
    resourceScope,
    policyVersion: input.policyVersion,
    dependencySnapshot: input.dependencySnapshot,
    approvalId: input.approvalId ?? null,
    status: cfg.status,
    createdAt: now,
    updatedAt: now
  }
  let outcome: IntentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      db.prepare(
        `INSERT INTO dispatch_intents
           (id, actor_bot_id, target_bot_id, project_id, squad_id, ticket_id, action,
            resource_scope, policy_version, dependency_snapshot, approval_id, status,
            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.intentId,
        record.actorBotId,
        record.targetBotId,
        record.projectId,
        record.squadId,
        record.ticketId,
        record.action,
        record.resourceScope,
        record.policyVersion,
        record.dependencySnapshot,
        record.approvalId,
        record.status,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: cfg.auditAction,
        subjectType: 'dispatch_intent',
        subjectId: record.intentId,
        beforeJson: null,
        afterJson: JSON.stringify({ ...record, ...cfg.afterExtra })
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // transaction đã rollback — bỏ qua, goal không giữ lock
      }
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('dispatch_intents: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as IntentMutationOutcome
  if (resolved.kind !== 'ok') {
    throw new Error(
      `dispatch_intents: ${cfg.auditAction} FAIL — ${
        resolved.kind === 'db' ? resolved.message : `outcome ${resolved.kind}`
      }`
    )
  }
  return resolved.record
}

/** Intent được authorize (decideDispatch allow) — lưu trước claim nguyên tử. */
export function createAuthorizedDispatchIntent(input: CreateDispatchIntentInput): DispatchIntent {
  return insertDispatchIntent(input, {
    status: 'authorized',
    auditAction: 'dispatch_intent.authorized'
  })
}

/** Intent bị deny (decideDispatch !allow) — reason vào after_json audit. */
export function createDeniedDispatchIntent(
  input: CreateDispatchIntentInput,
  reason: string
): DispatchIntent {
  assertNonEmpty('reason', reason)
  return insertDispatchIntent(input, {
    status: 'denied',
    auditAction: 'dispatch_intent.denied',
    afterExtra: { reason }
  })
}

/** Chuyển authorized → claimed (claim nguyên tử thắng). Lost race / không tồn
 *  tại → throw (intent mồ côi giữ audit trail). */
export function markDispatchIntentClaimed(intentId: string): DispatchIntent {
  assertNonEmpty('id', intentId)
  let outcome: IntentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db.prepare('SELECT * FROM dispatch_intents WHERE id = ?').get(intentId) as
        | IntentRow
        | undefined
        | null
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      if (row.status !== 'authorized') {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      const now = Date.now()
      db.prepare(
        'UPDATE dispatch_intents SET status = ?, updated_at = ? WHERE id = ? AND status = ?'
      ).run('claimed', now, intentId, 'authorized')
      const record = rowToIntent({ ...row, status: 'claimed', updated_at: now })
      insertAuditEvent(db, {
        actor: 'autonomy_cron',
        action: 'dispatch_intent.claimed',
        subjectType: 'dispatch_intent',
        subjectId: intentId,
        beforeJson: JSON.stringify(rowToIntent(row)),
        afterJson: JSON.stringify(record)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record }
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {
        // transaction đã rollback — bỏ qua, goal không giữ lock
      }
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error(
      'dispatch_intents: claimed FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as IntentMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(
      `dispatch_intents: intent ${intentId} không ở status authorized (missing/lost race) — không mark claimed`
    )
  }
  if (resolved.kind === 'db') {
    throw new Error(`dispatch_intents: claimed FAIL — ${resolved.message}`)
  }
  return resolved.record
}

/** List intent theo ticket — audit trail đầy đủ mọi quyết định dispatch. */
export function listDispatchIntentsByTicket(ticketId: string): DispatchIntent[] {
  assertNonEmpty('ticket_id', ticketId)
  return (
    withTeamDbVal((db: TeamDb) => {
      return (
        db
          .prepare('SELECT * FROM dispatch_intents WHERE ticket_id = ? ORDER BY created_at ASC')
          .all(ticketId) as IntentRow[]
      ).map(rowToIntent)
    }, [] as DispatchIntent[]) ?? []
  )
}

/** Đọc 1 intent theo id — null khi không có. */
export function getDispatchIntent(intentId: string): DispatchIntent | null {
  assertNonEmpty('id', intentId)
  const row = withTeamDbVal(
    (db: TeamDb) => db.prepare('SELECT * FROM dispatch_intents WHERE id = ?').get(intentId),
    null
  ) as IntentRow | null | undefined
  if (row === null || row === undefined) {
    return null
  }
  return rowToIntent(row)
}
