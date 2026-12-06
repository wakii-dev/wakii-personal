// Position Registry BO-005 (plan §7.3 PositionService — phần registry) — chức
// danh trên company_positions (migration v15). Pattern company-bot-registry.ts:
// mutation qua service, audit ATOMIC 1 event/mutation, throw NGOÀI
// withTeamDbVal. departmentId validate qua OrganizationService.getDepartment.
// assignPosition()/endPositionAssignment() là BO-006 — KHÔNG làm ở đây;
// responsibilities/requiredSkillIds cần Skill Catalog (BO-010) — chỉ lưu
// charter_ref nullable.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { getDepartment } from './company-org-service'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'
import type { CompanyPosition, PositionLevel } from '../../shared/company/company-org-types'

const LEVELS: readonly PositionLevel[] = ['executive', 'head', 'lead', 'specialist']

type PositionRow = {
  position_id: unknown
  department_id: unknown
  title: unknown
  level: unknown
  charter_ref: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToPosition(row: PositionRow): CompanyPosition {
  return {
    positionId: String(row.position_id),
    departmentId: String(row.department_id),
    title: String(row.title),
    level: row.level as PositionLevel,
    charterRef: row.charter_ref === null || row.charter_ref === undefined ? null : String(row.charter_ref),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`company_positions: ${field} bắt buộc không rỗng`)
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

type PositionMutationOutcome =
  | { kind: 'ok'; record: CompanyPosition }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

export type CreatePositionInput = {
  departmentId: string
  title: string
  level: PositionLevel
  /** Tham chiếu charter ngoài (file/doc id) — nội dung charter KHÔNG lưu DB. */
  charterRef?: string | null
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

/** Tạo chức danh: level sai throw TRƯỚC khi đụng DB; department phải tồn tại
 *  (throw ngoài, val không nuốt). Audit action 'position.create'. */
export function createPosition(input: CreatePositionInput): CompanyPosition {
  assertNonEmpty('departmentId', input.departmentId)
  assertNonEmpty('title', input.title)
  assertNonEmpty('actor', input.actor)
  if (!LEVELS.includes(input.level)) {
    throw new Error(
      `company_positions: level không hợp lệ — ${String(input.level)} (cho phép: executive|head|lead|specialist)`
    )
  }
  if (getDepartment(input.departmentId) === null) {
    throw new Error(`company_positions: departmentId "${input.departmentId}" không tồn tại`)
  }
  const now = Date.now()
  const record: CompanyPosition = {
    positionId: createNonSecureContextUuid(),
    departmentId: input.departmentId,
    title: input.title,
    level: input.level,
    charterRef: input.charterRef ?? null,
    createdAt: now,
    updatedAt: now
  }
  let outcome: PositionMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const dept = db
        .prepare('SELECT department_id FROM company_departments WHERE department_id = ?')
        .get(record.departmentId)
      if (dept === undefined || dept === null) {
        // race: department xoá giữa check ngoài và insert — FK cũng chặn, nhưng
        // báo lỗi readably
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        `INSERT INTO company_positions
           (position_id, department_id, title, level, charter_ref, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.positionId,
        record.departmentId,
        record.title,
        record.level,
        record.charterRef,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'position.create',
        subjectType: 'position',
        subjectId: record.positionId,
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
      outcome = { kind: 'db', message: String((e as { message?: unknown })?.message ?? e) }
    }
  }, null)
  if (outcome === null) {
    throw new Error('company_positions: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  if (outcome.kind === 'missing') {
    throw new Error(`company_positions: departmentId "${input.departmentId}" không tồn tại`)
  }
  if (outcome.kind === 'db') {
    throw new Error(`company_positions: create FAIL — ${outcome.message}`)
  }
  return outcome.record
}

export function getPosition(positionId: string): CompanyPosition | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_positions WHERE position_id = ?')
      .get(positionId) as PositionRow | undefined
    return row === undefined ? null : rowToPosition(row)
  }, null)
}

/** Toàn bộ chức danh — ORDER BY department_id, title (đọc ổn định cho UI). */
export function listPositions(): CompanyPosition[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare('SELECT * FROM company_positions ORDER BY department_id, title')
            .all() as PositionRow[]
        ).map(rowToPosition),
      []
    ) ?? []
  )
}

/** Chức danh của 1 department — ORDER BY title. */
export function listPositionsByDepartment(departmentId: string): CompanyPosition[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare('SELECT * FROM company_positions WHERE department_id = ? ORDER BY title')
            .all(departmentId) as PositionRow[]
        ).map(rowToPosition),
      []
    ) ?? []
  )
}
