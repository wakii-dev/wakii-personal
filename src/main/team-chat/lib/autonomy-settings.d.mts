/** Ambient declarations for the verbatim copy of the plugin's autonomy-settings.mjs (HOI-59 SF-3). */
export declare const AUTONOMY_KEY_PREFIX: string
export declare const TASK_SOURCE_KINDS: string[]
export declare function autonomyKey(roomId: string): string
export declare function defaultAutonomySettings(): {
  enabled: boolean
  taskSource: { kind: string; projectId: string; stateIds: string[] }
  maxConcurrent: number
  lastSeenIssueAt: string | null
  stallMs: number | null
}
export declare function normalizeAutonomySettings(raw: unknown): ReturnType<typeof defaultAutonomySettings>
export declare function readAutonomySettings(host: { call: (method: string, params?: any) => Promise<any> }, roomId: string): Promise<ReturnType<typeof defaultAutonomySettings>>
export declare function writeAutonomySettings(host: { call: (method: string, params?: any) => Promise<any> }, roomId: string, settings: unknown): Promise<ReturnType<typeof defaultAutonomySettings>>
