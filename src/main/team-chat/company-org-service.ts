/* oxlint-disable max-lines -- pre-existing length at wakii-dev tip; split deferred to a focused refactor */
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
  CompanyMembership,
  DepartmentStatus,
  MembershipType,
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
    description:
      row.description === null || row.description === undefined ? '' : String(row.description),
    headBotId:
      row.head_bot_id === null || row.head_bot_id === undefined ? null : String(row.head_bot_id),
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
    throw new Error(
      'company_departments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  // CFA không thấy assignment trong callback (withTeamDbVal là .mjs untyped) —
  // sau guard null outcome narrow về never; cast ngược union để đọc .kind
  const resolved = outcome as DepartmentMutationOutcome
  if (resolved.kind === 'duplicate') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_departments: create FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_departments: create FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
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
      throw new Error(
        `company_departments: cycle — ${departmentId} không thể tự làm cha của chính mình`
      )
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
  const changesDescription =
    patch.description !== undefined && patch.description !== before.description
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
      ).run(
        after.name,
        after.description,
        after.status,
        after.parentDepartmentId,
        after.updatedAt,
        departmentId
      )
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
    throw new Error(
      'company_departments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as DepartmentMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`company_departments: không có department ${departmentId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_departments: update FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_departments: update FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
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
    throw new Error(
      'company_departments: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as DepartmentMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`company_departments: không có department ${departmentId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_departments: assign-head FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(`company_departments: assign-head FAIL — trạng thái không ngờ ${resolved.kind}`)
  }
  return resolved.record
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
        (
          db.prepare('SELECT * FROM company_departments ORDER BY code').all() as DepartmentRow[]
        ).map(rowToDepartment),
      []
    ) ?? []
  )
}

/** Bộ 7 department khởi tạo — danh sách CHỐT theo plan §1.1/§1.2, KHÔNG suy
 *  luận thêm. headBotId để null hết (không auto-gán head). */
const DEFAULT_DEPARTMENTS: readonly { code: string; name: string; description: string }[] = [
  {
    code: 'executive-office',
    name: 'Executive Office',
    description: 'Ban điều hành / lãnh đạo công ty'
  },
  { code: 'product', name: 'Product', description: 'Sản phẩm — discovery, roadmap' },
  { code: 'engineering', name: 'Engineering', description: 'Kỹ thuật — kiến trúc, phát triển' },
  {
    code: 'quality-assurance',
    name: 'Quality Assurance',
    description: 'Đảm bảo chất lượng — kiểm thử độc lập'
  },
  {
    code: 'devops-infrastructure',
    name: 'DevOps & Infrastructure',
    description: 'CI/CD, hạ tầng, vận hành hệ thống'
  },
  { code: 'research', name: 'Research', description: 'Nghiên cứu kỹ thuật, đánh giá khả thi' },
  {
    code: 'support-maintenance',
    name: 'Support & Maintenance',
    description: 'Hỗ trợ, bảo trì, tài liệu hoá'
  }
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

// --- Membership BO-006 (plan §7.3 OrganizationService.addMembership /
// endMembership) — bot thuộc department trên company_memberships (migration
// v16). Home department đơn: tối đa 1 membership primary active per bot
// (chặn trong transaction — chống race writer khác); secondary thoải mái.
// endMembership chỉ set status=inactive + valid_to=now — KHÔNG xoá dòng
// (history giữ nguyên, plan §3.3). Audit subject_type 'membership'.

type MembershipRow = {
  membership_id: unknown
  bot_id: unknown
  department_id: unknown
  membership_type: unknown
  status: unknown
  valid_from: unknown
  valid_to: unknown
  created_at: unknown
  updated_at: unknown
}

function rowToMembership(row: MembershipRow): CompanyMembership {
  return {
    membershipId: String(row.membership_id),
    botId: String(row.bot_id),
    departmentId: String(row.department_id),
    membershipType: row.membership_type as MembershipType,
    status: row.status as CompanyMembership['status'],
    validFrom: Number(row.valid_from),
    validTo: row.valid_to === null || row.valid_to === undefined ? null : Number(row.valid_to),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

export function getMembership(membershipId: string): CompanyMembership | null {
  return withTeamDbVal((db: TeamDb) => {
    const row = db
      .prepare('SELECT * FROM company_memberships WHERE membership_id = ?')
      .get(membershipId) as MembershipRow | undefined
    return row === undefined ? null : rowToMembership(row)
  }, null)
}

type MembershipMutationOutcome =
  | { kind: 'ok'; record: CompanyMembership }
  | { kind: 'conflict'; message: string }
  | { kind: 'missing' }
  | { kind: 'db'; message: string }

export type AddMembershipInput = {
  botId: string
  departmentId: string
  membershipType: MembershipType
  /** Ai gây mutation — ghi vào audit event. */
  actor: string
}

/** Gắn bot vào department: bot phải tồn tại (adapter BO-004, không suy luận
 *  từ tên), department phải tồn tại (BO-005); primary active thứ 2 per bot
 *  bị chặn trong transaction. Audit action 'membership.create'. */
export function addMembership(input: AddMembershipInput): CompanyMembership {
  assertNonEmpty('botId', input.botId)
  assertNonEmpty('departmentId', input.departmentId)
  assertNonEmpty('actor', input.actor)
  if (input.membershipType !== 'primary' && input.membershipType !== 'secondary') {
    throw new Error(
      `company_memberships: membershipType không hợp lệ — ${String(input.membershipType)} (cho phép: primary|secondary)`
    )
  }
  if (getBot(input.botId) === null) {
    throw new Error(
      `company_memberships: botId "${input.botId}" không tồn tại trong company_bot_registry (lookup qua adapter BO-004, không suy luận từ tên)`
    )
  }
  if (getDepartment(input.departmentId) === null) {
    throw new Error(`company_memberships: departmentId "${input.departmentId}" không tồn tại`)
  }
  const now = Date.now()
  const record: CompanyMembership = {
    membershipId: createNonSecureContextUuid(),
    botId: input.botId,
    departmentId: input.departmentId,
    membershipType: input.membershipType,
    status: 'active',
    validFrom: now,
    validTo: null,
    createdAt: now,
    updatedAt: now
  }
  let outcome: MembershipMutationOutcome | null = null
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
      const dept = db
        .prepare('SELECT department_id FROM company_departments WHERE department_id = ?')
        .get(input.departmentId)
      if (dept === undefined || dept === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      // invariant home department đơn — đếm trong cùng transaction để race
      // writer khác không chen được giữa check và insert
      const primaryRow = db
        .prepare(
          `SELECT COUNT(*) AS n FROM company_memberships
           WHERE bot_id = ? AND membership_type = 'primary' AND status = 'active'`
        )
        .get(input.botId) as { n: unknown }
      if (input.membershipType === 'primary' && Number(primaryRow?.n ?? 0) > 0) {
        db.exec('ROLLBACK')
        outcome = {
          kind: 'conflict',
          message: `bot "${input.botId}" đã có membership primary active — endMembership cái cũ trước khi thêm cái mới (home department đơn)`
        }
        return
      }
      db.prepare(
        `INSERT INTO company_memberships
           (membership_id, bot_id, department_id, membership_type, status, valid_from, valid_to, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        record.membershipId,
        record.botId,
        record.departmentId,
        record.membershipType,
        record.status,
        record.validFrom,
        record.validTo,
        record.createdAt,
        record.updatedAt
      )
      insertAuditEvent(db, {
        actor: input.actor,
        action: 'membership.create',
        subjectType: 'membership',
        subjectId: record.membershipId,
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
      'company_memberships: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as MembershipMutationOutcome
  if (resolved.kind === 'conflict') {
    throw new Error(resolved.message)
  }
  if (resolved.kind === 'missing') {
    throw new Error(
      `company_memberships: bot/department biến mất giữa check và insert — botId="${input.botId}" departmentId="${input.departmentId}"`
    )
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_memberships: addMembership FAIL — ${resolved.message}`)
  }
  return resolved.record
}

/** Kết thúc membership: set status=inactive + valid_to=now — KHÔNG xoá dòng
 *  (history giữ nguyên). Đã inactive trước đó → no-op trả record, KHÔNG write
 *  KHÔNG audit (pattern updateDepartment no-op). Audit action 'membership.end'. */
export function endMembership(membershipId: string, actor: string): CompanyMembership {
  assertNonEmpty('actor', actor)
  const before = getMembership(membershipId)
  if (before === null) {
    throw new Error(`company_memberships: không có membership ${membershipId}`)
  }
  if (before.status === 'inactive') {
    return before
  }
  const now = Date.now()
  const after: CompanyMembership = { ...before, status: 'inactive', validTo: now, updatedAt: now }
  let outcome: MembershipMutationOutcome | null = null
  withTeamDbVal((db: TeamDb) => {
    db.exec('BEGIN')
    try {
      const row = db
        .prepare('SELECT * FROM company_memberships WHERE membership_id = ?')
        .get(membershipId)
      if (row === undefined || row === null) {
        db.exec('ROLLBACK')
        outcome = { kind: 'missing' }
        return
      }
      db.prepare(
        'UPDATE company_memberships SET status = ?, valid_to = ?, updated_at = ? WHERE membership_id = ?'
      ).run(after.status, after.validTo, after.updatedAt, membershipId)
      insertAuditEvent(db, {
        actor,
        action: 'membership.end',
        subjectType: 'membership',
        subjectId: membershipId,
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
      'company_memberships: ghi FAIL — team-chat DB không mở được (thấy log [team-db])'
    )
  }
  const resolved = outcome as MembershipMutationOutcome
  if (resolved.kind === 'missing') {
    throw new Error(`company_memberships: không có membership ${membershipId}`)
  }
  if (resolved.kind === 'db') {
    throw new Error(`company_memberships: endMembership FAIL — ${resolved.message}`)
  }
  if (resolved.kind !== 'ok') {
    throw new Error(
      `company_memberships: endMembership FAIL — trạng thái không ngờ ${resolved.kind}`
    )
  }
  return resolved.record
}

export function listBotMemberships(botId: string): CompanyMembership[] {
  return (
    withTeamDbVal(
      (db: TeamDb) =>
        (
          db
            .prepare(
              'SELECT * FROM company_memberships WHERE bot_id = ? ORDER BY valid_from, membership_id'
            )
            .all(botId) as MembershipRow[]
        ).map(rowToMembership),
      []
    ) ?? []
  )
}
