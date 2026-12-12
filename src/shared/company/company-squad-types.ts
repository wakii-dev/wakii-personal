// Squad tạm thời theo project (plan §6.1) — KHÔNG phải cấu trúc org ổn định;
// membership bắt buộc position assignment hợp lệ (§3.3).
// Types song song company-org-types.ts. SquadService không tạo Bot Identity
// mới (§16.2) — lead/bot đều trỏ registry có sẵn.

/** Vòng đời squad — close chỉ status flip, KHÔNG DELETE (§22.1). */
export type SquadStatus = 'active' | 'closed'

/** Một squad theo project (plan §6.1). */
export type CompanySquad = {
  squadId: string
  /** TEXT thuần, KHÔNG FK — chưa có bảng project (plan §12.6 open question). */
  projectId: string
  /** null = chưa có lead (pattern headBotId BO-005). */
  leadBotId: string | null
  status: SquadStatus
  createdAt: number
  updatedAt: number
}

export type CreateSquadInput = {
  projectId: string
  leadBotId?: string | null
  actor: string
}

/** Vòng đời squad membership — remove chỉ set inactive + validTo (§22.1). */
export type SquadMembershipStatus = 'active' | 'inactive'

/** Bot tham gia squad — N---N qua bảng trung gian (plan §3.2). */
export type CompanySquadMembership = {
  membershipId: string
  squadId: string
  botId: string
  /** FK company_position_assignments — phải hợp lệ (same bot + active, §3.3). */
  assignmentId: string
  responsibility: string
  status: SquadMembershipStatus
  /** null = còn hiệu lực; removeSquadMember set = thời điểm remove. */
  validTo: number | null
  validFrom: number
  createdAt: number
  updatedAt: number
}

export type AddSquadMemberInput = {
  squadId: string
  botId: string
  assignmentId: string
  responsibility: string
  actor: string
}
