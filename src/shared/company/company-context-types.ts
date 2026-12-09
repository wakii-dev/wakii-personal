// Company Context BO-009 — read model cho Captain/Chief of Staff routing +
// reporting (plan §15.3). Aggregation CHỈ ĐỌC từ 5 bảng company (BO-004/005/006:
// registry + departments + positions + memberships + assignments). Không có
// type riêng cho write — file này chỉ mô tả snapshot/digest trả về.
//
// Lift deferred fields (BO-014, plan line 1354): 5 trường domain
// (activeProjects/activeSquads/openRisks/pendingApprovals/policyVersion) giờ
// CÓ nguồn — BO-012 squads, BO-011 approvals, BO-011 policy engine; openRisks
// chưa có bảng risks (BO-015) → literal 0.
//
// Quy ước tên (plan §7.1/§7.4): registry không có cột display-name và identity
// là con trỏ sang Bots system (SOUL/MEMORY 1 nguồn) — các trường *name ở đây
// ĐỔI botId, KHÔNG suy luận tên từ SOUL/MEMORY hay từ keyword.

import type { PositionLevel, MembershipType, AssignmentStatus } from './company-org-types'
import type { BotRegistryStatus } from './company-bot-types'

/** Tóm tắt 1 department cho context của Captain. mission map trực tiếp từ
 *  description của department (BO-005) — không trường mission riêng trong DB. */
export type DepartmentSummary = {
  departmentId: string
  name: string
  mission?: string | null
  /** Head canonical (BO-005) — null/undefined = chưa có head, KHÔNG suy luận. */
  headBotId?: string | null
  /** Đổi từ headBotId (xem quy ước tên đầu file). */
  headName?: string | null
  /** Số membership ĐANG active gắn department (primary + secondary). */
  activeMemberCount: number
}

/** Một chức danh + số assignment đang active trên chức danh đó. */
export type PositionSummary = {
  positionId: string
  title: string
  departmentId: string
  level: PositionLevel
  activeAssignmentCount: number
}

/** Một dòng nhân sự trong workforce — bot KHÔNG membership nào vẫn xuất hiện
 *  (homeDepartmentId null) để Captain thấy đủ nhân sự. */
export type WorkforceSummary = {
  botId: string
  /** Đổi từ botId (xem quy ước tên đầu file). */
  name: string
  status: BotRegistryStatus
  /** Home department từ membership primary ĐANG active — null = không có. */
  homeDepartmentId?: string | null
  homeDepartmentName?: string | null
  /** Title của các assignment ĐANG active (đã sort alphabetically). */
  activePositionTitles: string[]
  /** Số squad membership ĐANG active — capacity workload (BO-013 §8.1). */
  activeSquadCount: number
  /** Limit squad đồng thời — DEFAULT_BOT_CONCURRENCY_LIMIT (BO-013). */
  concurrencyLimit: number
}

/** Thành viên đang active của 1 department (listDepartmentMembers) — gồm cả
 *  secondary. validFrom giữ nguyên từ membership để sort ổn định. */
export type DepartmentMember = {
  botId: string
  /** Đổi từ botId (xem quy ước tên đầu file). */
  name: string
  membershipType: MembershipType
  status: AssignmentStatus
  validFrom: number
}

/** Snapshot tổ chức 1 lần đọc (plan §15.3 CompanyContext). */
export type CompanyContext = {
  departments: DepartmentSummary[]
  positions: PositionSummary[]
  workforce: WorkforceSummary[]
  /** Date.now() lúc đọc — đồng hồ máy nội bộ, không phải thời gian phân tán. */
  generatedAt: number
  /** Lift BO-014 (line 1354): số project có ít nhất 1 squad active
   *  (COUNT DISTINCT project_id trên company_squads active). */
  activeProjects: number
  /** Lift BO-014: số squad đang active. */
  activeSquads: number
  /** Lift BO-014: rủi ro đang mở — chưa có bảng risks (BO-015) → 0. */
  openRisks: number
  /** Lift BO-014: approval chờ duyệt (company_approvals decision='pending'). */
  pendingApprovals: number
  /** Lift BO-014: phiên bản policy engine đang áp dụng (POLICY_ENGINE_ID). */
  policyVersion: string
}

/** Digest số đếm cho báo cáo định kỳ (plan §15.3 CompanyDigest):
 *  botCount/departmentCount đếm TẤT CẢ dòng (kể cả inactive/retired — Captain
 *  cần thấy quy mô thật); các count còn lại giới hạn status='active'. */
export type CompanyDigest = {
  botCount: number
  activeBotCount: number
  departmentCount: number
  /** Department có head_bot_id khác null (kể cả department inactive). */
  filledHeadCount: number
  membershipActiveCount: number
  assignmentActiveCount: number
  generatedAt: number
}
