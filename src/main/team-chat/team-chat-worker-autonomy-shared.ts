// HOI-59 SF-3 — shared types + storage unwrap for the builtin autonomy worker
// modules (split from team-chat-worker-autonomy.ts to stay under max-lines).
// Type-level only; team-db.mjs passes the real handle through unchanged.
import type { TeamChatStorageBridge } from './team-chat-protocol'

export type AutonomyCliRun = (args: string[], timeoutMs?: number) => Promise<string>

export type TeamDbRow = Record<string, unknown>
export type TeamDbStatement = {
  run: (...params: unknown[]) => { changes: number }
  get: (...params: unknown[]) => TeamDbRow | undefined
  all: (...params: unknown[]) => TeamDbRow[]
}
// exec: better-sqlite3 Database.exec — service company-* (BO-004+) mở
// transaction BEGIN/COMMIT/ROLLBACK; thiếu member này → TS2339 mọi call-site.
export type TeamDb = { prepare: (sql: string) => TeamDbStatement; exec: (sql: string) => void }

export type AutonomyWorkerDeps = {
  bridge: TeamChatStorageBridge
  log?: (m: string) => void
  notify?: (n: { title: string; body: string }) => Promise<unknown>
  /** CLI seam — default execFile orca via orcaCliEnv; tests inject a stub. */
  cliRun?: AutonomyCliRun
  /** decideTick inject (autonomy-cron-loop tests/dev-pilot PASS override). */
  decideTick?: (input: unknown) => {
    action: string
    ticket?: TeamDbRow
    blockedIds?: number[]
    emptyCount?: number
  }
  /** runCaptain override (tests assert spawn without launching claude). */
  runCaptain?: (room: string, ticket: TeamDbRow, at: number) => Promise<void>
  /** fetchIssues override — poll seam track for tests. */
  fetchIssues?: (input: {
    room: string
    taskSource: Record<string, unknown> & { kind: string }
    updatedSince: number | null
  }) => Promise<TeamDbRow[]>
}

/** Unwrap the plugin host's storage.get envelope: `{value: {value: data}}` or `{value: data}`. */
export function unwrapStoredValue(stored: unknown): unknown {
  const outer = stored as { value?: { value?: unknown } | unknown } | null
  if (!outer || typeof outer !== 'object') {
    return undefined
  }
  const inner = outer.value
  if (inner && typeof inner === 'object' && 'value' in (inner as Record<string, unknown>)) {
    return (inner as { value?: unknown }).value
  }
  return inner
}
