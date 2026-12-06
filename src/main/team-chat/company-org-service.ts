// Organization Registry BO-005 (plan §7.3 OrganizationService) — Department
// registry trên company_departments (migration v15). Pattern y hệt
// company-bot-registry.ts: mutation chỉ qua hàm service dưới đây (không ai ghi
// table trực tiếp), mỗi mutation ghi 1 audit event ATOMIC trong cùng
// transaction (BEGIN/COMMIT chung với row chính). Lỗi validate throw NGOÀI
// withTeamDbVal (val nuốt lỗi write — GH quy ước team-db). headBotId lookup
// QUA adapter BO-004 (getBot) — không suy luận từ tên (plan §7.4). Cycle
// parent A→B→A chặn ở updateDepartment (tạo mới không thể tự cycle — node
// mới chưa có con; cap depth 50 chống chain hỏng).
import { createNonSecureContextUuid } from '../../shared/identifiers/non-secure-context-uuid'
import { withTeamDbVal } from './lib/team-db.mjs'
import { getBot } from './company-bot-registry'
import type { TeamDb } from './team-chat-worker-autonomy-shared'
import type { CompanyAuditEvent } from '../../shared/company/company-bot-types'
import type {
  CompanyDepartment,
  DepartmentStatus,
  OrganizationSeedReport
} from '../../shared/company/company-org-types'

const DEPARTMENT_STATUSES: readonly DepartmentStatus[] = ['active', 'inactive']
const MAX_PARENT_CHAIN_DEPTH = 50

type DepartmentRow = {
  department_id: unknown
  code: unknown
  name: unknown
  description: unknown
  head_bot_id: unknown
  parent_department_id: unknown
  status: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToDepartment(row: DepartmentRow): CompanyDepartment {
  return {
    departmentId: String(row.department_id),
    code: String(row.code),
    name: String(row.name),
    description: row.description === null || row.description === undefined ? '' : String(row.description),
    headBotId: row.head_bot_id === null || row.head_bot_id === undefined ? null : String(row.head_bot_id),
    parentDepartmentId:
      row.parent_department_id === null || row.parent_department_id === undefined
        ? null
        : String(row.parent_department_id),
    status: row.status as DepartmentStatus,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function assertNonEmpty(field: string, value: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`company_departments: ${field} bắt buộc không rỗng`)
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

type DepartmentMutationOutcome =
  | { kind: 'ok'; record: CompanyDepartment }
  | { kind: 'duplicate'; message: string }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

export type CreateDepartmentInput = {
  code: string
  name: string
  description: string
  headBotId?: string | null
  parentDepartmentId?: string | null
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

/** Tạo department: code UNIQUE (chặn ở transaction, throw NGOÀI — chống race
 *  writer khác chen giữa check và insert); headBotId phải tồn tại trong
 *  company_bot_registry (qua getBot BO-004); parentDepartmentId phải tồn tại. */
export function createDepartment(input: CreateDepartmentInput): CompanyDepartment {
  assertNonEmpty('code', input.code)
  assertNonEmpty('name', input.name)
  assertNonEmpty('actor', input.actor)
  const headBotId = input.headBotId ?? null
  const parentDepartmentId = input.parentDepartmentId ?? null
  if (headBotId !== null && getBot(headBotId) === null) {
    throw new Error(
      `company_departments: headBotId "${headBotId}" không tồn tại trong company_bot_registry (lookup qua adapter BO-004, không suy luận từ tên)`
    )
  }
  if (parentDepartmentId !== null && getDepartment(parentDepartmentId) === null) {
    throw new Error(`company_departments: parentDepartmentId "${parentDepartmentId}" không tồn tại`)
  }
  const now = Date.now()
  const record: CompanyDepartment = {
    departmentId: createNonSecureContextUuid(),
    code: input.code,
    name: input.name,
    description: input.description,
    headBotId,
    parentDepartmentId,
    status: 'active',
    createdAt: now,
    updatedAt: now
  }
  let outcome: DepartmentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const clash = db
        .prepare('SELECT department_id FROM company_departments WHERE code = ?')
        .get(record.code)
      if (clash !== undefined && clash !== null) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'duplicate',
          message: `code department đã tồn tại — code=${record.code}`
        }
        return
      }
      db.prepare(
        `INSERT INTO company_departments
           (department_id, code, name, description, head_bot_id, parent_department_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.departmentId,
        record.code,
        record.name,
        record.description,
        record.headBotId,
        record.parentDepartmentId,
        record.status,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'department.create',
        subjectType: 'department',
        subjectId: record.departmentId,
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
    throw new Error('company_departments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  if (outcome.kind === 'duplicate') {
    throw new Error(outcome.message)
  }
  if (outcome.kind === 'db') {
    throw new Error(`company_departments: create FAIL — ${outcome.message}`)
  }
  return outcome.record
}

/** Đi chuỗi parent từ startId lên gốc — true nếu chạm targetId (cycle), hoặc
 *  chain sâu hơn cap (coi như hỏng, chặn luôn). */
function parentChainReaches(startId: string, targetId: string): boolean {
  let currentId: string | null = startId
  for (let depth = 0; depth < MAX_PARENT_CHAIN_DEPTH && currentId !== null; depth++) {
    if (currentId === targetId) {
      return true
    }
    currentId = getDepartment(currentId)?.parentDepartmentId ?? null
  }
  return currentId !== null
}

export type DepartmentPatch = {
  name?: string
  description?: string
  status?: DepartmentStatus
  /** null = xoá parent (department thành cấp gốc). */
  parentDepartmentId?: string | null
}

/** Cập nhật department: parent mới phải tồn tại + chặn cycle (A parent B rồi
 *  B parent A — walk chuỗi parent từ parent mới, chạm chính node đang sửa →
 *  throw; cap depth 50). Patch không đổi giá trị nào → no-op trả record hiện
 *  tại, KHÔNG write KHÔNG audit (pattern setBotStatus BO-004). */
export function updateDepartment(
  departmentId: string,
  patch: DepartmentPatch,
  actor: string
): CompanyDepartment {
  assertNonEmpty('actor', actor)
  if (patch.status !== undefined && !DEPARTMENT_STATUSES.includes(patch.status)) {
    throw new Error(`company_departments: status không hợp lệ — ${String(patch.status)}`)
  }
  const before = getDepartment(departmentId)
  if (before === null) {
    throw new Error(`company_departments: không có department ${departmentId}`)
  }
  const newParent = patch.parentDepartmentId
  if (newParent !== undefined && newParent !== null) {
    if (newParent === departmentId) {
      throw new Error(`company_departments: cycle — ${departmentId} không thể tự làm cha của chính mình`)
    }
    if (getDepartment(newParent) === null) {
      throw new Error(`company_departments: parentDepartmentId "${newParent}" không tồn tại`)
    }
    if (parentChainReaches(newParent, departmentId)) {
      throw new Error(
        `company_departments: cycle A→B→A — gán parent "${newParent}" cho ${departmentId} tạo vòng (${departmentId} nằm trên chuỗi parent của ${newParent})`
      )
    }
  }
  const changesName = patch.name !== undefined && patch.name !== before.name
  const changesDescription = patch.description !== undefined && patch.description !== before.description
  const changesStatus = patch.status !== undefined && patch.status !== before.status
  const changesParent =
    patch.parentDepartmentId !== undefined && patch.parentDepartmentId !== before.parentDepartmentId
  if (!changesName && !changesDescription && !changesStatus && !changesParent) {
    return before
  }
  const now = Date.now()
  const after: CompanyDepartment = {
    ...before,
    name: changesName ? (patch.name as string) : before.name,
    description: changesDescription ? (patch.description as string) : before.description,
    status: changesStatus ? (patch.status as DepartmentStatus) : before.status,
    parentDepartmentId: changesParent ? (newParent as string | null) : before.parentDepartmentId,
    updatedAt: now
  }
  let outcome: DepartmentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_departments WHERE department_id = ?')
        .get(departmentId)
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        `UPDATE company_departments
         SET name = ?, description = ?, status = ?, parent_department_id = ?, updated_at = ?
         WHERE department_id = ?`
      ).run(after.name, after.description, after.status, after.parentDepartmentId, after.updatedAt, departmentId)
      insertAuditEvent(db, {
        actor,
        action: 'department.update',
        subjectType: 'department',
        subjectId: departmentId,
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
    throw new Error('company_departments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  if (outcome.kind === 'missing') {
    throw new Error(`company_departments: không có department ${departmentId}`)
  }
  if (outcome.kind === 'db') {
    throw new Error(`company_departments: update FAIL — ${outcome.message}`)
  }
  return outcome.record
}

/** Gán head bot cho department — headBotId phải tồn tại trong
 *  company_bot_registry (qua getBot BO-004, không suy luận); null = bỏ head.
 *  Audit action 'org.assign-head'. Head y nguyên cũ → no-op không audit. */
export function assignDepartmentHead(
  departmentId: string,
  headBotId: string | null,
  actor: string
): CompanyDepartment {
  assertNonEmpty('actor', actor)
  const before = getDepartment(departmentId)
  if (before === null) {
    throw new Error(`company_departments: không có department ${departmentId}`)
  }
  if (headBotId !== null && getBot(headBotId) === null) {
    throw new Error(
      `company_departments: headBotId "${headBotId}" không tồn tại trong company_bot_registry (lookup qua adapter BO-004, không suy luận từ tên)`
    )
  }
  if (before.headBotId === headBotId) {
    return before
  }
  const now = Date.now()
  const after: CompanyDepartment = { ...before, headBotId, updatedAt: now }
  let outcome: DepartmentMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_departments WHERE department_id = ?')
        .get(departmentId)
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        'UPDATE company_departments SET head_bot_id = ?, updated_at = ? WHERE department_id = ?'
      ).run(after.headBotId, after.updatedAt, departmentId)
      insertAuditEvent(db, {
        actor,
        action: 'org.assign-head',
        subjectType: 'department',
        subjectId: departmentId,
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
    throw new Error('company_departments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])')
  }
  if (outcome.kind === 'missing') {
    throw new Error(`company_departments: không có department ${departmentId}`)
  }
  if (outcome.kind === 'db') {
    throw new Error(`company_departments: assign-head FAIL — ${outcome.message}`)
  }
  return outcome.record
}

export function getDepartment(departmentId: string): CompanyDepartment | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_departments WHERE department_id = ?')
      .get(departmentId) as DepartmentRow | undefined
    return row === undefined ? null : rowToDepartment(row)
  }, null)
}

export function listDepartments(): CompanyDepartment[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (db.prepare('SELECT * FROM company_departments ORDER BY code').all() as DepartmentRow[]).map(
          rowToDepartment
        ),
      []
    ) ?? []
  )
}

/** Bộ 7 department khởi tạo — danh sách CHỐT theo plan §1.1/§1.2, KHÔNG suy
 *  luận thêm. headBotId để null hết (không auto-gán head). */
const DEFAULT_DEPARTMENTS: readonly { code: string; name: string; description: string }[] = [
  { code: 'executive-office', name: 'Executive Office', description: 'Ban điều hành / lãnh đạo công ty' },
  { code: 'product', name: 'Product', description: 'Sản phẩm — discovery, roadmap' },
  { code: 'engineering', name: 'Engineering', description: 'Kỹ thuật — kiến trúc, phát triển' },
  { code: 'quality-assurance', name: 'Quality Assurance', description: 'Đảm bảo chất lượng — kiểm thử độc lập' },
  { code: 'devops-infrastructure', name: 'DevOps & Infrastructure', description: 'CI/CD, hạ tầng, vận hành hệ thống' },
  { code: 'research', name: 'Research', description: 'Nghiên cứu kỹ thuật, đánh giá khả thi' },
  { code: 'support-maintenance', name: 'Support & Maintenance', description: 'Hỗ trợ, bảo trì, tài liệu hoá' }
]

/** Seed bộ department khởi tạo — CHỈ khi bảng RỖNG (pattern
 *  bootstrapBotRegistry BO-004); đã có dữ liệu → no-op {seeded: 0}. Mỗi row
 *  seed ghi 1 audit action 'seed'. */
export function seedDefaultDepartments(actor = 'bootstrap'): OrganizationSeedReport {
  assertNonEmpty('actor', actor)
  const report: OrganizationSeedReport = { seeded: 0 }
  withTeamDbVal((db: TeamDb) => {
    const countRow = db.prepare('SELECT COUNT(*) AS n FROM company_departments').get() as {
      n: unknown
    }
    if (Number(countRow?.n ?? 0) > 0) {
      return
    }
    for (const d of DEFAULT_DEPARTMENTS) {
      const now = Date.now()
      const record: CompanyDepartment = {
        departmentId: createNonSecureContextUuid(),
        code: d.code,
        name: d.name,
        description: d.description,
        headBotId: null,
        parentDepartmentId: null,
        status: 'active',
        createdAt: now,
        updatedAt: now
      }
      db.exec('BEGIN')
      db.prepare(
        `INSERT INTO company_departments
           (department_id, code, name, description, head_bot_id, parent_department_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.departmentId,
        record.code,
        record.name,
        record.description,
        record.headBotId,
        record.parentDepartmentId,
        record.status,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor,
        action: 'seed',
        subjectType: 'department',
        subjectId: record.departmentId,
        beforeJson: null,
        afterJson: JSON.stringify(record)
      })
      db.exec('COMMIT')
      report.seeded += 1
    }
  }, null)
  return report
}
