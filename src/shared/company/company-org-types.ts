// Organization Registry BO-005 — Department + Position tách khỏi Bot Identity
// (plan §3.2/§3.4). Types song song company-bot-types.ts. Position KHÔNG có
// responsibilities/requiredSkillIds — cần Skill Catalog (BO-010), chỉ giữ
// charter_ref nullable. Membership/Assignment là BO-006 — không định nghĩa ở
// đây. SOUL/MEMORY không nhân bản (plan §7.1): department chỉ trỏ headBotId
// canonical, không chứa nội dung bot.

/** Vòng đời đơn vị tổ chức (plan §3.4 Department.status). */
export type DepartmentStatus = 'active' | 'inactive'

/** Cấp chức danh — độc lập với bot (plan §3.4 Position.level). */
export type PositionLevel = 'executive' | 'head' | 'lead' | 'specialist'

/** Một department trong sơ đồ tổ chức (plan §1.1). */
export type CompanyDepartment = {
  departmentId: string
  /** Định danh ngắn UNIQUE, kebab-case (vd 'engineering'). */
  code: string
  name: string
  description: string
  /** Head canonical — null = chưa có head (không suy luận từ tên, plan §7.4). */
  headBotId: string | null
  /** Department cha — null = cấp gốc; service chặn cycle (A→B→A). */
  parentDepartmentId: string | null
  status: DepartmentStatus
  createdAt: number
  updatedAt: number
}

/** Một chức danh thuộc department — không gắn với bot cụ thể (plan §3.2). */
export type CompanyPosition = {
  positionId: string
  departmentId: string
  title: string
  level: PositionLevel
  /** Tham chiếu charter ngoài (vd file/doc id) — nội dung charter không lưu DB. */
  charterRef: string | null
  createdAt: number
  updatedAt: number
}

/** Báo cáo seed bộ department khởi tạo (pattern bootstrapBotRegistry BO-004). */
export type OrganizationSeedReport = {
  seeded: number
}

/** Loại membership/assignment — home department đơn: tối đa 1 primary active
 *  per bot; secondary không giới hạn (plan §3.3). */
export type MembershipType = 'primary' | 'secondary'

/** Vòng đời membership/assignment — end chỉ set inactive + valid_to, KHÔNG xoá
 *  dòng (history giữ nguyên, BO-006). */
export type AssignmentStatus = 'active' | 'inactive'

/** Bot thuộc department (plan §3.4 DepartmentMembership). */
export type CompanyMembership = {
  membershipId: string
  botId: string
  departmentId: string
  membershipType: MembershipType
  status: AssignmentStatus
  validFrom: number
  /** null = còn hiệu lực; endMembership set = thời điểm end. */
  validTo: number | null
  createdAt: number
  updatedAt: number
}

/** Bot giữ chức danh (plan §3.4 PositionAssignment) — departmentId phải khớp
 *  position.departmentId (service chặn mismatch, plan §3.3 consistency). */
export type CompanyPositionAssignment = {
  assignmentId: string
  botId: string
  positionId: string
  departmentId: string
  assignmentType: MembershipType
  status: AssignmentStatus
  validFrom: number
  /** null = còn hiệu lực; endPositionAssignment set = thời điểm end. */
  validTo: number | null
  createdAt: number
  updatedAt: number
}
