/** Ambient declarations for the verbatim copy of the plugin's autonomy-settings.mjs (HOI-59 SF-1). */
export declare const AUTONOMY_KEY_PREFIX: string
export declare function autonomyKey(roomId: string): string
export declare function readAutonomySettings(
  host: { call: (method: string, args?: unknown) => Promise<unknown> },
  roomId: string
): Promise<Record<string, unknown> | null>
export declare function writeAutonomySettings(
  host: { call: (method: string, args?: unknown) => Promise<unknown> },
  roomId: string,
  settings: unknown
): Promise<Record<string, unknown>>
// HOI-59 SF-4 — defaults + normalize consumed by builtin-autonomy-settings.
export declare function defaultAutonomySettings(): {
  enabled: boolean
  taskSource: { kind: string; projectId: string; stateIds: string[] }
  maxConcurrent: number
  lastSeenIssueAt: string | null
  stallMs: number | null
}
export declare function normalizeAutonomySettings(raw: unknown): {
  enabled: boolean
  taskSource: { kind: string; projectId: string; stateIds: string[] }
  maxConcurrent: number
  lastSeenIssueAt: string | null
  stallMs: number | null
}
