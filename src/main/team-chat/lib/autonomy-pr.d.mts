/** Ambient declarations for the verbatim copy of the plugin's autonomy-pr.mjs (HOI-59 SF-3). */
export declare function prBranchFor(ticket: unknown): string
export declare function promoteTicketToPr(
  db: unknown,
  ticketId: number,
  opts?: { prUrl?: string; prState?: string }
): unknown
export declare function blockTicketForPr(
  db: unknown,
  ticketId: number,
  errorMessage: string
): { status: string; notifyRoom?: boolean }
export declare function buildPrCommentText(ticket: unknown, prUrl: string): string
export declare function buildMergeAuditText(
  ticket: unknown,
  opts?: { instance?: string; ci?: unknown; prUrl?: string; ts?: number }
): string
export declare function prGateDecision(info: unknown): { action: string; reason: string }
export declare function buildPrReadyText(ticket: unknown, prUrl: string): string
export declare function pollPrStates(
  db: unknown,
  room: string,
  deps: {
    viewPr: unknown
    log?: (m: string) => void
    announce?: (room: string, text: string) => void
  }
): Promise<{ merged?: Record<string, unknown>[] }>
