// BO-011 — Permission grant + policy decision + approval types (plan §5.1,
// §7.2). KHÔNG suy quyền từ skill catalog/role/prompt (plan §14.4, §16.2).
// botId/capabilityId nằm Ở CẤP grant (cột bảng §7.2), không trong scope.

/** Chiều ràng buộc scope grant — mọi chiều optional. */
export type PermissionScopeDimension = {
  projectId?: string
  repository?: string
  branchPattern?: string
  environment?: 'local' | 'test' | 'staging' | 'production'
  pathPrefixes?: string[]
}

export type PermissionGrantStatus = 'active' | 'revoked' | 'expired'

export type PermissionGrant = {
  grantId: string
  botId: string
  capabilityId: string
  scope: PermissionScopeDimension
  grantedBy: string
  reason: string
  policyVersion: string
  status: PermissionGrantStatus
  /** null = không hết hạn — authorize check read-time, không lazy-update. */
  expiresAt: number | null
  createdAt: number
  updatedAt: number
}

export type GrantPermissionInput = {
  botId: string
  capabilityId: string
  scope?: PermissionScopeDimension
  grantedBy: string
  reason: string
  policyVersion: string
  expiresAt?: number | null
  actor: string
}

/** Quyết fail-closed: unknown KHÔNG BAO GIỜ là allow (§17.4). */
export type PolicyDecision =
  | { effect: 'allow'; policyId: string; scope: string; obligations?: string[] }
  | { effect: 'deny'; policyId: string; reason: string }
  | {
      effect: 'approval_required'
      policyId: string
      approverRole: 'head' | 'owner'
      reason: string
    }
  /** unknown KHÔNG có policyId — engine không đủ thông tin để quyết. */
  | { effect: 'unknown'; reason: string }

/** Bối cảnh lần gọi authorize — dùng để match scope. */
export type PolicyContext = {
  projectId?: string | null
  repository?: string | null
  branch?: string | null
  environment?: string | null
  paths?: string[]
  now?: number
}

export type ApprovalDecision = 'pending' | 'approved' | 'denied'

export type ApprovalRecord = {
  approvalId: string
  requester: string
  action: string
  resource: string
  decision: ApprovalDecision
  /** null đến khi có quyết. */
  approver: string | null
  reason: string | null
  evidenceRef: string | null
  createdAt: number
  updatedAt: number
}

export type RequestApprovalInput = {
  requester: string
  action: string
  resource: string
  reason?: string
  actor: string
}

export type RecordApprovalDecisionInput = {
  approvalId: string
  approver: string
  decision: 'approved' | 'denied'
  evidenceRef?: string | null
  actor: string
}
