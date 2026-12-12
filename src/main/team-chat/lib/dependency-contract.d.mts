// BO-002A — ambient types for dependency-contract.mjs (pattern autonomy-cron-loop.d.mts)

// Contract (plan §18.3):
// @typedef {{state:'not_required'}} DependencyNotRequired
// @typedef {{state:'known', blockers:string[], checkedAt:number}} DependencyKnown
// @typedef {{state:'unknown', reason:string, checkedAt:number}} DependencyUnknown
// @typedef {DependencyNotRequired|DependencyKnown|DependencyUnknown} DependencyResult
export type DependencyResult =
  | { state: 'not_required' }
  | { state: 'known'; blockers: string[]; checkedAt: number }
  | { state: 'unknown'; reason: string; checkedAt: number }

// tickets.depends_on comma-separated ("HOI-40,HOI-42") → identifiers sạch.
export function parseDependsOn(raw: unknown): string[]

// DI pattern: exec inject để test, resolveLocalTicket tra ticket local
export function createDependencyReader(opts?: {
  exec?: (args: string[]) => Promise<string>
  resolveLocalTicket?: (identifier: string) => Promise<{ status: string } | null>
  now?: () => number
}): (ticket?: { identifier?: string; dependsOn?: unknown }) => Promise<DependencyResult>
