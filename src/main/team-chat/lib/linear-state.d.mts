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
// HOI-59 SF-3 — consumed by team-chat-worker-autonomy.
export declare function buildLinearDoneComment(ticket: unknown, room: string): string
export declare function syncLinearTicketState(
  ticket: unknown,
  opts?: {
    linearState?: string | null
    room?: string
    commentText?: string | null
    kvGet?: (key: string) => string | null
    kvSet?: (key: string, value: string) => void
    kvClaim?: (key: string, value: string) => boolean
    runStatusSet?: (identifier: string, state: string) => Promise<unknown>
    runComment?: (identifier: string, body: string) => Promise<unknown>
    log?: (m: string) => void
  }
): Promise<{ ok: boolean; skipped?: boolean; state: string | null; error?: string }>
