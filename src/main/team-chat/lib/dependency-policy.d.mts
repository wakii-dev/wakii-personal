// BO-002B — ambient types for dependency-policy.mjs (pattern dependency-contract.d.mts)

// Contract (plan §18.3, mirror dependency-contract.d.mts):
// @typedef {{state:'not_required'}} DependencyNotRequired
// @typedef {{state:'known', blockers:string[], checkedAt:number}} DependencyKnown
// @typedef {{state:'unknown', reason:string, checkedAt:number}} DependencyUnknown
export type DependencyResult =
  | { state: 'not_required' }
  | { state: 'known'; blockers: string[]; checkedAt: number }
  | { state: 'unknown'; reason: string; checkedAt: number }

export type DispatchDecision = { allow: boolean; reason: string }

// Pure policy: company_strict (default) fail-closed (unknown/shape lạ deny),
// legacy fail-open nguyên trạng (mọi result allow).
export function decideDispatch(
  result: DependencyResult | unknown,
  opts?: { mode?: 'company_strict' | 'legacy' }
): DispatchDecision
