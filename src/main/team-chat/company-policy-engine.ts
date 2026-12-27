// BO-011 — Policy engine (plan §5.1, §17.2, §17.4). Fail-closed: unknown
// KHÔNG BAO GIỜ là allow — capability chưa đăng ký / deps lỗi → 'unknown',
// caller phải dừng, KHÔNG suy quyền từ skill catalog/role/prompt (§14.4,
// §16.2). Quyết theo grant: active + scope khớp; expiry check READ-TIME
// (expiresAt > now lúc authorize, không lazy-update DB). R3 → duyệt head,
// R4 → duyệt owner (plan §17.2 risk tier); R0-R2 không grant hợp lệ → deny.
// Deps injectable — engine pure, không mở DB trực tiếp.
import { getCapabilityByAction } from './company-capability'
import { listPermissionGrants } from './company-permission-grant'
import type { CompanyCapabilityRecord } from '../../shared/company/company-capability-types'
import type {
  PermissionGrant,
  PermissionScopeDimension,
  PolicyContext,
  PolicyDecision
} from '../../shared/company/company-policy-types'

export const POLICY_ENGINE_ID = 'company_strict@1'

export type PolicyEngineDeps = {
  getCapabilityByAction: (action: string) => CompanyCapabilityRecord | null
  listPermissionGrantsForBot: (botId: string) => PermissionGrant[]
}

const DEFAULT_DEPS: PolicyEngineDeps = {
  getCapabilityByAction,
  listPermissionGrantsForBot: (botId: string) => listPermissionGrants({ botId })
}

export type PolicyEngine = {
  authorize(action: string, actorBotId: string, context?: PolicyContext): PolicyDecision
}

function assertNonEmpty(field: string, value: string): void {
  if (!value || !value.trim()) {
    throw new Error(`policy engine: ${field} bắt buộc không rỗng`)
  }
}

/** Mỗi chiều scope undefined = không ràng buộc; defined → ctx phải khớp đúng. */
export function scopeMatches(scope: PermissionScopeDimension, ctx?: PolicyContext): boolean {
  if (scope.projectId !== undefined && ctx?.projectId !== scope.projectId) {
    return false
  }
  if (scope.repository !== undefined && ctx?.repository !== scope.repository) {
    return false
  }
  if (scope.environment !== undefined && ctx?.environment !== scope.environment) {
    return false
  }
  if (scope.branchPattern !== undefined) {
    if (scope.branchPattern !== '*') {
      if (scope.branchPattern.endsWith('*')) {
        const prefix = scope.branchPattern.slice(0, -1)
        if (!(ctx?.branch ?? '').startsWith(prefix)) {
          return false
        }
      } else if (ctx?.branch !== scope.branchPattern) {
        return false
      }
    }
  }
  const prefixes = scope.pathPrefixes
  if (prefixes !== undefined && prefixes.length > 0) {
    const paths = ctx?.paths ?? []
    if (paths.length === 0) {
      return false
    }
    if (!paths.every((p) => prefixes.some((prefix) => p.startsWith(prefix)))) {
      return false
    }
  }
  return true
}

export function createPolicyEngine(deps: Partial<PolicyEngineDeps> = {}): PolicyEngine {
  const d: PolicyEngineDeps = { ...DEFAULT_DEPS, ...deps }
  return {
    authorize(action: string, actorBotId: string, context?: PolicyContext): PolicyDecision {
      assertNonEmpty('action', action)
      assertNonEmpty('actorBotId', actorBotId)

      let cap: CompanyCapabilityRecord | null
      try {
        cap = d.getCapabilityByAction(action)
      } catch (e) {
        return {
          effect: 'unknown',
          reason: `policy engine: lookup capability ${action} lỗi: ${String(e)}`
        }
      }
      if (!cap) {
        return {
          effect: 'unknown',
          reason: `policy engine: action ${action} chưa đăng ký capability — fail-closed`
        }
      }

      let grants: PermissionGrant[]
      try {
        grants = d.listPermissionGrantsForBot(actorBotId)
      } catch (e) {
        return {
          effect: 'unknown',
          reason: `policy engine: đọc grant của ${actorBotId} lỗi: ${String(e)}`
        }
      }

      const now = context?.now ?? Date.now()
      const invalid: string[] = []
      for (const g of grants) {
        if (g.capabilityId !== cap.capabilityId) {
          continue
        }
        if (g.status === 'revoked') {
          invalid.push('revoked')
          continue
        }
        if (g.status === 'expired') {
          invalid.push('expired')
          continue
        }
        if (g.expiresAt !== null && g.expiresAt <= now) {
          invalid.push('hết hạn')
          continue
        }
        if (!scopeMatches(g.scope, context)) {
          invalid.push('scope không khớp')
          continue
        }
        return { effect: 'allow', policyId: POLICY_ENGINE_ID, scope: JSON.stringify(g.scope) }
      }

      const detail = invalid.length ? ` — ${invalid.join('; ')}` : ''
      if (cap.riskTier === 'R3') {
        return {
          effect: 'approval_required',
          policyId: POLICY_ENGINE_ID,
          approverRole: 'head',
          reason: `bot ${actorBotId} cần duyệt head cho ${action} (R3, chưa có grant hợp lệ${detail})`
        }
      }
      if (cap.riskTier === 'R4') {
        return {
          effect: 'approval_required',
          policyId: POLICY_ENGINE_ID,
          approverRole: 'owner',
          reason: `bot ${actorBotId} cần duyệt owner cho ${action} (R4, chưa có grant hợp lệ${detail})`
        }
      }
      return {
        effect: 'deny',
        policyId: POLICY_ENGINE_ID,
        reason: `bot ${actorBotId} không có grant hợp lệ cho ${action}${detail}`
      }
    }
  }
}
