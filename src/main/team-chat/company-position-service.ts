/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
// Position Registry BO-005 (plan §7.3 PositionService — phần registry) — chức
// danh trên company_positions (migration v15). Pattern company-bot-registry.ts:
// mutation qua service, audit ATOMIC 1 event/mutation, throw NGOÀI
// withTeamDbVal. departmentId validate qua OrganizationService.getDepartment.
// responsibilities/requiredSkillIds cần Skill Catalog (BO-010) — chỉ lưu
// charter_ref nullable.
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { getBot } from './company-bot-registry'
import { getDepartment } from './company-org-service'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'
import type {
  CompanyPosition,
  CompanyPositionAssignment,
  MembershipType,
  PositionLevel
} from '../../shared/company/company-org-types'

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
    charterRef:
      row.charter_ref === null || row.charter_ref === undefined ? null : String(row.charter_ref),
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
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as PositionMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`company_positions: departmentId "${input.departmentId}" không tồn tại`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_positions: create FAIL — ${resolved.message}`)
  }
  return resolved.record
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

// --- Position Assignment BO-006 (plan §7.3 PositionService.assignPosition /
// endPositionAssignment / listBotPositions) — bot giữ chức danh trên
// company_position_assignments (migration v16). departmentId của assignment
// PHẢI khớp position.departmentId (service chặn ở validate NGOÀI transaction —
// consistency plan §3.3). KHÔNG cap primary cho assignment (cap chỉ áp dụng
// membership — plan §3.3). endPositionAssignment chỉ set status=inactive +
// valid_to=now — KHÔNG xoá dòng (history giữ nguyên). Audit subject_type
// 'position_assignment'.

type AssignmentRow = {
  assignment_id: unknown
  bot_id: unknown
  position_id: unknown
  department_id: unknown
  assignment_type: unknown
  status: unknown
  valid_from: unknown
  valid_to: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToAssignment(row: AssignmentRow): CompanyPositionAssignment {
  return {
    assignmentId: String(row.assignment_id),
    botId: String(row.bot_id),
    positionId: String(row.position_id),
    departmentId: String(row.department_id),
    assignmentType: row.assignment_type as MembershipType,
    status: row.status as CompanyPositionAssignment['status'],
    validFrom: Number(row.valid_from),
    validTo: row.valid_to === null || row.valid_to === undefined ? null : Number(row.valid_to),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

export function getPositionAssignment(assignmentId: string): CompanyPositionAssignment | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_position_assignments WHERE assignment_id = ?')
      .get(assignmentId) as AssignmentRow | undefined
    return row === undefined ? null : rowToAssignment(row)
  }, null)
}

type AssignmentMutationOutcome =
  | { kind: 'ok'; record: CompanyPositionAssignment }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

export type AssignPositionInput = {
  botId: string
  positionId: string
  /** Phải khớp position.departmentId — không suy luận từ chức danh. */
  departmentId: string
  assignmentType: MembershipType
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

/** Gán chức danh cho bot: bot phải tồn tại (adapter BO-004, không suy luận
 *  từ tên), position phải tồn tại (BO-005), department phải tồn tại VÀ khớp
 *  position.departmentId. Audit action 'position.assign'. */
export function assignPosition(input: AssignPositionInput): CompanyPositionAssignment {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('positionId', input.positionId)
  assertNonEmpty('departmentId', input.departmentId)
  assertNonEmpty('actor', input.actor)
  if (input.assignmentType !== 'primary' && input.assignmentType !== 'secondary') {
    throw new Error(
      `company_position_assignments: assignmentType không hợp lệ — ${String(input.assignmentType)} (cho phép: primary|secondary)`
    )
  }
  if (getBot(input.botId) === null) {
    throw new Error(
      `company_position_assignments: botId "${input.botId}" không tồn tại trong company_bot_registry (lookup qua adapter BO-004, không suy luận từ tên)`
    )
  }
  const position = getPosition(input.positionId)
  if (position === null) {
    throw new Error(`company_position_assignments: positionId "${input.positionId}" không tồn tại`)
  }
  if (getDepartment(input.departmentId) === null) {
    throw new Error(
      `company_position_assignments: departmentId "${input.departmentId}" không tồn tại`
    )
  }
  if (input.departmentId !== position.departmentId) {
    throw new Error(
      `company_position_assignments: departmentId "${input.departmentId}" không khớp position.departmentId "${position.departmentId}" — assignment phải cùng department với chức danh (plan §3.3)`
    )
  }
  const now = Date.now()
  const record: CompanyPositionAssignment = {
    assignmentId: createNonSecureContextUuid(),
    botId: input.botId,
    positionId: input.positionId,
    departmentId: input.departmentId,
    assignmentType: input.assignmentType,
    status: 'active',
    validFrom: now,
    validTo: null,
    createdAt: now,
    updatedAt: now
  }
  let outcome: AssignmentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const bot = db
        .prepare('SELECT bot_id FROM company_bot_registry WHERE bot_id = ?')
        .get(input.botId)
      if (bot === undefined || bot === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      const position_ = db
        .prepare('SELECT position_id FROM company_positions WHERE position_id = ?')
        .get(input.positionId)
      if (position_ === undefined || position_ === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      const dept = db
        .prepare('SELECT department_id FROM company_departments WHERE department_id = ?')
        .get(input.departmentId)
      if (dept === undefined || dept === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        `INSERT INTO company_position_assignments
           (assignment_id, bot_id, position_id, department_id, assignment_type, status, valid_from, valid_to, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.assignmentId,
        record.botId,
        record.positionId,
        record.departmentId,
        record.assignmentType,
        record.status,
        record.validFrom,
        record.validTo,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'position.assign',
        subjectType: 'position_assignment',
        subjectId: record.assignmentId,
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
    throw new Error(
      'company_position_assignments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as AssignmentMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(
      `company_position_assignments: bot/position/department biến mất giữa check và insert — botId="${input.botId}" positionId="${input.positionId}" departmentId="${input.departmentId}"`
    )
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_position_assignments: assignPosition FAIL — ${resolved.message}`)
  }
  return resolved.record
}

/** Kết thúc assignment: set status=inactive + valid_to=now — KHÔNG xoá dòng
 *  (history giữ nguyên). Đã inactive trước đó → no-op trả record, KHÔNG write
 *  KHÔNG audit (pattern updateDepartment no-op). Audit action 'position.end'. */
export function endPositionAssignment(
  assignmentId: string,
  actor: string
): CompanyPositionAssignment {
  assertNonEmpty('actor', actor)
  const before = getPositionAssignment(assignmentId)
  if (before === null) {
    throw new Error(`company_position_assignments: không có assignment ${assignmentId}`)
  }
  if (before.status === 'inactive') {
    return before
  }
  const now = Date.now()
  const after: CompanyPositionAssignment = {
    ...before,
    status: 'inactive',
    validTo: now,
    updatedAt: now
  }
  let outcome: AssignmentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_position_assignments WHERE assignment_id = ?')
        .get(assignmentId)
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        'UPDATE company_position_assignments SET status = ?, valid_to = ?, updated_at = ? WHERE assignment_id = ?'
      ).run(after.status, after.validTo, after.updatedAt, assignmentId)
      insertAuditEvent(db, {
        actor,
        action: 'position.end',
        subjectType: 'position_assignment',
        subjectId: assignmentId,
        beforeJson: JSON.stringify(before),
        afterJson: JSON.stringify(after)
      })
      db.exec('COMMIT')
      outcome = { kind: 'ok', record: after }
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
    throw new Error(
      'company_position_assignments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as AssignmentMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`company_position_assignments: không có assignment ${assignmentId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(
      `company_position_assignments: endPositionAssignment FAIL — ${resolved.message}`
    )
  }
  return resolved.record
}

/** Assignment của 1 bot — ORDER BY valid_from, assignment_id (đọc ổn định cho UI). */
export function listBotPositions(botId: string): CompanyPositionAssignment[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare(
              'SELECT * FROM company_position_assignments WHERE bot_id = ? ORDER BY valid_from, assignment_id'
            )
            .all(botId) as AssignmentRow[]
        ).map(rowToAssignment),
      []
    ) ?? []
  )
}
