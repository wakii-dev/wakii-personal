// Contract cho create Skill trong UI Skills (task_d0904f814472) — dùng chung
// main (handlers) và preload (bridge typing).
export type SkillCreateInput = { name: string; description: string; content: string }

export type SkillPlacementOutcome = {
  provider: string
  status: 'canonical' | 'installed' | 'unchanged' | 'skipped' | 'failed' | 'removed'
}

export type SkillCreateResult =
  | { ok: true; canonicalPath: string; placements: SkillPlacementOutcome[] }
  | { ok: false; error: string }

export type SkillProviderPlacementStatus = 'ready' | 'missing' | 'outdated'

export type HomeSkillProviderStatus = {
  name: string
  providers: { provider: string; status: SkillProviderPlacementStatus }[]
}

export type SkillProviderStatusResult = { ok: true; skills: HomeSkillProviderStatus[] }

export type SkillPlacementsUpdateResult = {
  ok: true
  placed: { name: string; provider: string; status: string }[]
}

export type SkillSyncResult =
  | { ok: true; placements: SkillPlacementOutcome[] }
  | { ok: false; error: string }

export type SkillReadResult = { ok: true; markdown: string } | { ok: false; error: string }

export type SkillUpdateResult =
  | { ok: true; previous: number; editedAt: boolean }
  | { ok: false; error: string }

export type SkillDeleteHomeResult = { ok: true; removed: string[] } | { ok: false; error: string }
