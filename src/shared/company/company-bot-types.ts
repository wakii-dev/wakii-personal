// Bot Registry phase đầu (BO-004) — liên kết Bot Identity hiện có (Bots system,
// SOUL/MEMORY 1 nguồn sự thật) với botId canonical, nền cho
// Department/Position/Membership (BO-005/006). Types song song
// company-roster-types.ts — KHÔNG sửa type roster cũ (compatibility giữ nguyên).
// SOUL/MEMORY không nhân bản sang đây: registry chỉ giữ identityRef (con trỏ),
// nội dung bot vẫn ở Bots (plan §7.1).

/** Nguồn của record registry: native = bot sinh trong Bots system; adopted =
 *  identity ngoài được nhận vào tổ chức. */
export type BotSource = 'native' | 'adopted'

/** Vòng đời nhân sự bot trong registry (plan §3.2 CompanyBot.status). */
export type BotRegistryStatus = 'active' | 'inactive' | 'suspended' | 'retired'

/** Một bot canonical trong registry công ty. */
export type CompanyBotRecord = {
  /** botId canonical — cho native chính là botId Bots system hiện có. */
  botId: string
  /** Tham chiếu identity Bots system, convention `bots:<botId>`. UNIQUE —
   *  1 identity chỉ có 1 record registry (không nhân bản nhân sự). */
  identityRef: string
  source: BotSource
  status: BotRegistryStatus
  createdAt: number
  updatedAt: number
}

/** Một thay đổi registry có audit (plan §7.1: mọi mutation phải ghi audit). */
export type CompanyAuditEvent = {
  eventId: string
  /** Ai gây thay đổi ('bootstrap', 'ceo', ... — chuỗi tự do, không suy luận). */
  actor: string
  /** 'register' | 'set_status' | ... */
  action: string
  /** Loại subject bị đụng — BO-004 chỉ 'bot'. */
  subjectType: string
  subjectId: string
  /** JSON trạng thái trước/sau (mutation tạo mới: before null). */
  beforeJson: string | null
  afterJson: string | null
  createdAt: number
}

/** Báo cáo bootstrap/migration — record không map được identity KHÔNG tự
 *  active (plan §7.4): chỉ liệt kê unresolved, không ghi registry. */
export type BotRegistryMigrationReport = {
  registered: number
  unresolved: Array<{
    /** Vị trí nguồn không map được (vd kv key ghế bot). */
    origin: string
    reason: string
  }>
}
