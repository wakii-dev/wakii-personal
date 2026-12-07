// BO-010B — Capability Registry (plan §5.2, §7.2). Bảng company_capabilities
// (migration v19) đăng ký hành động hệ thống (read-repo, edit-file…) làm dữ
// liệu chuẩn hoá cho Policy Engine (BO-011). KHÔNG suy permission. Pattern
// copy company-bot-skill.ts: MutationOutcome union, withTeamDbVal +
// BEGIN/COMMIT, insertAuditEvent cùng transaction, validate throw NGOÀI
// withTeamDbVal vì val nuốt lỗi write, null outcome → throw DB-open, cast
// `outcome as MutationOutcome` sau guard null. Audit đọc lại qua
// listAuditEvents import từ company-bot-registry.ts.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { listAuditEvents } from './company-bot-registry'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type {
  CapabilityResourceType,
  CapabilityRiskTier,
  CompanyCapabilityRecord
} from '../../shared/company/company-capability-types'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'

const RISK_TIERS: readonly CapabilityRiskTier[] = ['R0', 'R1', 'R2', 'R3', 'R4']
const RESOURCE_TYPES: readonly CapabilityResourceType[] = [
  'repo',
  'worktree',
  'branch',
  'environment',
  'ticket',
  'secret',
  'policy'
]
// Dùng chung regex style SKILL_NAME: action là danh từ định danh (read-repo…).
const ACTION_NAME = /^[a-z0-9-]+$/

type CapabilityRow = {
  capability_id: unknown
  action: unknown
  resource_type: unknown
  risk_tier: unknown
  description: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToRecord(row: CapabilityRow): CompanyCapabilityRecord {
  return {
    capabilityId: String(row.capability_id),
    action: String(row.action),
    resourceType: row.resource_type as CapabilityResourceType,
    riskTier: row.risk_tier as CapabilityRiskTier,
    description: row.description === null ? null : String(row.description),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`company_capabilities: ${field} bắt buộc không rỗng`)
  }
}

/** Why throw NGOÀI withTeamDbVal: val nuốt lỗi write (GH quy ước team-db) —
 *  lỗi validate/duplicate phải nổi lên caller, không im lặng. */
export type RegisterCapabilityInput = {
  capabilityId: string
  action: string
  resourceType: CapabilityResourceType
  riskTier: CapabilityRiskTier
  description?: string
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

type MutationOutcome =
  | { kind: 'ok'; record: CompanyCapabilityRecord }
  | { kind: 'duplicate'; message: string }
  | { kind: 'missing'; message: string }
  | { kind: 'db'; message: string }

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code
  if (typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT')) {
    return true
  }
  return String((e as { message?: unknown } | null)?.message ?? '').includes('UNIQUE')
}

/** Đăng ký capability (mutation + audit 'grant' 1 transaction). Trùng action
 *  (khác capabilityId) → throw: action là danh từ định danh duy nhất. Trùng
 *  capabilityId → throw. Validate enum/format throw NGOÀI DB. */
export function registerCapability(input: RegisterCapabilityInput): CompanyCapabilityRecord {
  assertNonEmpty('capabilityId', input.capabilityId)
  assertNonEmpty('action', input.action)
  assertNonEmpty('actor', input.actor)
  if (!RISK_TIERS.includes(input.riskTier)) {
    throw new Error(`company_capabilities: risk_tier không hợp lệ — ${String(input.riskTier)}`)
  }
  if (!RESOURCE_TYPES.includes(input.resourceType)) {
    throw new Error(
      `company_capabilities: resource_type không hợp lệ — ${String(input.resourceType)}`
    )
  }
  if (!ACTION_NAME.test(input.action)) {
    throw new Error(`company_capabilities: action không khớp [a-z0-9-] — ${input.action}`)
  }
  const description = input.description?.trim() || null
  const now = Date.now()
  const record: CompanyCapabilityRecord = {
    capabilityId: input.capabilityId,
    action: input.action,
    resourceType: input.resourceType,
    riskTier: input.riskTier,
    description,
    createdAt: now,
    updatedAt: now
  }
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const clash = db
        .prepare('SELECT capability_id FROM company_capabilities WHERE action = ?')
        .get(input.action)
      if (clash !== undefined && clash !== null) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'duplicate',
          message: `capability action đã tồn tại — ${input.action}`
        }
        return
      }
      db.prepare(
        `INSERT INTO company_capabilities
           (capability_id, action, resource_type, risk_tier, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.capabilityId,
        record.action,
        record.resourceType,
        record.riskTier,
        record.description,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'grant',
        subjectType: 'capability',
        subjectId: input.capabilityId,
        beforeJson: null,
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
      outcome = isUniqueViolation(e)
        ? {
            kind: 'duplicate',
            message: `capability đã tồn tại (UNIQUE race) — ${input.capabilityId}:${input.action}`
          }
        : { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('company_capabilities: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'duplicate') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'missing') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_capabilities: register FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_capabilities: register FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
}

/** Thu hồi capability (DELETE hẳn + audit 'revoke' 1 transaction). Row không
 *  tồn tại → throw (fence fail-loud). */
export function revokeCapability(
  capabilityId: string,
  input: { actor: string }
): CompanyCapabilityRecord {
  assertNonEmpty('capabilityId', capabilityId)
  assertNonEmpty('actor', input.actor)
  let outcome: MutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_capabilities WHERE capability_id = ?')
        .get(capabilityId) as CapabilityRow | undefined
      if (row === undefined) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'missing',
          message: `company_capabilities: không có capability ${capabilityId}`
        }
        return
      }
      const before = rowToRecord(row)
      db.prepare('DELETE FROM company_capabilities WHERE capability_id = ?').run(capabilityId)
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'revoke',
        subjectType: 'capability',
        subjectId: capabilityId,
        beforeJson: JSON.stringify(before),
        afterJson: null
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: before }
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
    throw new Error('company_capabilities: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  const resolved = outcome as MutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_capabilities: revoke FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_capabilities: revoke FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
}

/** Theo capabilityId, hoặc null khi không có. */
export function getCapability(capabilityId: string): CompanyCapabilityRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_capabilities WHERE capability_id = ?')
      .get(capabilityId) as CapabilityRow | undefined
    return row === undefined ? null : rowToRecord(row)
  }, null)
}

/** Theo action, hoặc null khi không có. */
export function getCapabilityByAction(action: string): CompanyCapabilityRecord | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_capabilities WHERE action = ?')
      .get(action) as CapabilityRow | undefined
    return row === undefined ? null : rowToRecord(row)
  }, null)
}

/** Mọi record, hoặc lọc theo riskTier — ORDER BY risk_tier, action. */
export function listCapabilities(input?: { riskTier?: CapabilityRiskTier }): CompanyCapabilityRecord[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (input?.riskTier === undefined
          ? db.prepare('SELECT * FROM company_capabilities ORDER BY risk_tier, action').all()
          : db
              .prepare('SELECT * FROM company_capabilities WHERE risk_tier = ? ORDER BY risk_tier, action')
              .all(input.riskTier)) as CapabilityRow[],
      []
    )?.map(rowToRecord) ?? []
  )
}

/** Copy private insertAuditEvent (pattern registry — không export bản gốc). */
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

export { listAuditEvents }
