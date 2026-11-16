/** Ambient declarations for the verbatim copy of the plugin's linear-state.mjs (HOI-59 SF-1). */
export declare function linearState(
  issueId: string,
  opts?: { now?: () => number; spawnSync?: unknown }
): {
  identifier?: string
  title?: string
  state: string
  url?: string
  updatedAt?: unknown
  reason?: string
}
export declare function clearLinearStateCache(): void
