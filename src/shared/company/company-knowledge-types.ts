// BO-015 — Knowledge artifact + risk registry types (plan §27.1–27.3)
//
// Artifact fields per §27.2 verbatim: owner, version, timestamp,
// source/provenance, status, freshness, access scope. FENCE §27.2: Knowledge
// Service KHÔNG tự biến report thành policy — service chỉ registry + retrieval.
// §27.3: KHÔNG shared memory khổng lồ — bots nhận REFERENCE (contentRef),
// không nhồi nội dung.

/** 7 loại artifact (§27.1 bảng). */
export type ArtifactKind =
  | 'project_brief'
  | 'adr'
  | 'research_report'
  | 'codebase_map'
  | 'task_handoff'
  | 'test_evidence'
  | 'release_evidence'

/** Vòng đời artifact. */
export type ArtifactStatus = 'draft' | 'published' | 'superseded' | 'archived'

/** Knowledge artifact registry record (§27.2). */
export type KnowledgeArtifact = {
  artifactId: string
  kind: ArtifactKind
  title: string
  ownerBotId: string
  version: number
  source: string
  status: ArtifactStatus
  freshnessDays: number
  accessScope: string
  contentRef: string
  supersededBy: string | null
  createdAt: number
  updatedAt: number
}

/** Publish artifact mới — version=1, status='published'. */
export type PublishArtifactInput = {
  kind: ArtifactKind
  title: string
  ownerBotId: string
  source: string
  accessScope: string
  contentRef: string
  freshnessDays?: number
  actor: string
}

/** Supersede artifact — version+1 'published', bản cũ 'superseded'. */
export type SupersedeArtifactInput = {
  artifactId: string
  contentRef: string
  source: string
  actor: string
}

/** Risk severity 4 giá trị. */
export type RiskSeverity = 'critical' | 'high' | 'medium' | 'low'

/** Risk status 3 giá trị. */
export type RiskStatus = 'open' | 'mitigated' | 'closed'

/** Risk registry record — mở lại placeholder openRisks BO-014. */
export type RiskRecord = {
  riskId: string
  title: string
  severity: RiskSeverity
  status: RiskStatus
  linkedGoalId: string | null
  linkedProjectId: string | null
  ownerBotId: string
  createdAt: number
  updatedAt: number
  closedAt: number | null
}

/** Mở risk mới — status khởi điểm 'open'. */
export type OpenRiskInput = {
  title: string
  severity: RiskSeverity
  ownerBotId: string
  linkedGoalId?: string | null
  linkedProjectId?: string | null
  actor: string
}
