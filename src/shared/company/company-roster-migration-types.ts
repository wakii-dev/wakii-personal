// BO-007 — types migration roster → registry + compat adapter (plan §7.4).
// Roster cũ CHỈ ĐỌC (record gốc giữ nguyên để rollback an toàn); mọi mutation
// đi qua service BO-004/005/006. Resolve botId qua Bot Registry exact lookup
// theo member.id — KHÔNG suy luận tên (plan §7.4). Mapping groupId→department
// + role→Position là constant TƯỜNG MINH do owner duyệt — default RỖNG → run
// thật đầu tiên gần như toàn unresolved/review queue (đúng thiết kế). Dual-read
// listMembersCompat: KHÔNG dual-write (roster cũ vẫn nguồn duy nhất lúc chuyển).
import type { CompanyRosterMember } from './company-roster-types'
import type { BotRegistryStatus } from './company-bot-types'
import type { PositionLevel } from './company-org-types'

/** Loại bất thường migration không tự quyết (plan §7.4): identity = botId
 *  không resolve được qua registry/Bots; group = groupId chưa có mapping duyệt;
 *  role = role chưa có mapping Position duyệt; conflict = lỗi service (vd
 *  membership primary đụng ghế khác) hoặc tên nhân sự trùng. */
export type RosterUnresolvedKind = 'identity' | 'group' | 'role' | 'conflict'

/** Một mục review queue — KHÔNG tự active, KHÔNG tự ghi registry/membership. */
export type RosterUnresolved = {
  kind: RosterUnresolvedKind
  /** Vị trí nguồn không map được: member.id (hoặc kèm groupId). */
  origin: string
  reason: string
}

/** Mapping groupId roster → department registry — từng dòng do owner duyệt. */
export type RosterGroupMapping = {
  /** Department code (kebab-case UNIQUE) — service BO-005 tạo nếu thiếu. */
  code: string
  name: string
}

/** Mapping role roster → Position registry — role string KHÔNG tự thành
 *  Position nếu chưa có dòng duyệt (BO-007 spec điểm 4). departmentCode phải
 *  TỒN TẠI (từ group mapping hoặc DB) — migration không tự tạo theo role. */
export type RosterRoleMapping = {
  departmentCode: string
  title: string
  level: PositionLevel
}

/** Báo cáo migrateRosterToRegistry. dry-run đi cùng đường walk nhưng KHÔNG
 *  ghi gì: counters đếm "sẽ tạo", skippedExisting luôn 0. */
export type RosterMigrationReport = {
  dryRun: boolean
  /** Số member roster đọc được (không tính dòng kv JSON hỏng). */
  totalMembers: number
  /** Dòng kv roster JSON parse fail — listRosterMembers bỏ qua im, báo cáo
   *  đếm riêng qua raw scan. */
  invalidJson: number
  /** Số member nằm trong nhóm tên trùng lower-case — bị loại khỏi migration. */
  duplicateNames: number
  /** Member resolve được botId (đã có registry hoặc register mới). */
  mapped: number
  /** Member groupId null — pool công ty, không gắn membership. */
  pool: number
  departmentsCreated: number
  positionsCreated: number
  membershipsCreated: number
  assignmentsCreated: number
  /** Membership/assignment active đã tồn tại theo botId — run 2 bỏ qua. */
  skippedExisting: number
  unresolved: RosterUnresolved[]
}

/** Member roster hợp nhất registry (dual-read, KHÔNG dual-write): botId null
 *  = member chỉ có trong roster cũ chưa resolve; registry-only bot KHÔNG
 *  được tổng hợp vào đây (import bot qua ensureRosterBots là đường riêng). */
export type CompanyRosterMemberCompat = CompanyRosterMember & {
  botId: string | null
  registryStatus: BotRegistryStatus | null
  /** Department active của bot theo registry — rỗng khi botId null. */
  departmentIds: string[]
}
