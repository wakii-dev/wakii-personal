// BO-010B — company_capabilities shared types (plan §5.2 risk tier, §7.2
// resource model). KHÔNG suy permission — Policy Engine là BO-011.

/** Plan §5.2: R0 Read / R1 Reversible write / R2 Shared change / R3 Production / R4 Governance-financial. */
export type CapabilityRiskTier = 'R0' | 'R1' | 'R2' | 'R3' | 'R4'

/** Nguồn dữ liệu capability tác động: repo, worktree, branch, environment, ticket, secret, policy. */
export type CapabilityResourceType =
  | 'repo'
  | 'worktree'
  | 'branch'
  | 'environment'
  | 'ticket'
  | 'secret'
  | 'policy'

export type CompanyCapabilityRecord = {
  capabilityId: string
  action: string
  resourceType: CapabilityResourceType
  riskTier: CapabilityRiskTier
  description: string | null
  createdAt: number
  updatedAt: number
}

/** Báo cáo seed 12 capability §17.3 (convention BO-007/BO-010A report). */
export type CapabilitySeedReport = {
  seeded: number
  skippedExisting: number
  failures: CapabilitySeedFailure[]
}

export type CapabilitySeedFailure = {
  capabilityId: string
  reason: string
}
