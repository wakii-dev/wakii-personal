// BO-010A — company_bot_skills shared types (plan §3.2 BotSkill). KHÔNG suy
// permission (BO-011 lo sau) — chỉ association + evidence provenance.

/** Nguồn khai báo claim skill (plan §14.3 migration 3 bước). */
export type BotSkillSource = 'native' | 'legacy-roster' | 'owner'

/** 'verified' chỉ hợp lệ khi evidenceRef non-empty (rule §14.3). */
export type BotSkillConfidence = 'unverified' | 'verified'

export type CompanyBotSkillRecord = {
  botId: string
  skillId: string
  source: BotSkillSource
  confidence: BotSkillConfidence
  proficiency: string | null
  evidenceRef: string | null
  createdAt: number
  updatedAt: number
}

/** Báo cáo backfill roster skillIds → BotSkill (convention BO-007 report). */
export type SkillMigrationReport = {
  dryRun: boolean
  totalMembers: number
  skillClaims: number
  skippedExisting: number
  unresolved: SkillMigrationUnresolved[]
}

export type SkillMigrationUnresolved = {
  kind: 'identity' | 'skill' | 'conflict'
  origin: string
  reason: string
}
