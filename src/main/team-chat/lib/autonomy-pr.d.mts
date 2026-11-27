/** Ambient declarations for the verbatim copy of the plugin's autonomy-pr.mjs (HOI-59 SF-3). */
export declare function prBranchFor(ticket: any): string
export declare function promoteTicketToPr(db: any, ticketId: number, opts?: { prUrl?: string; prState?: string }): unknown
export declare function blockTicketForPr(db: any, ticketId: number, errorMessage: string): { status: string; notifyRoom?: boolean }
export declare function buildPrCommentText(ticket: any, prUrl: string): string
export declare function buildMergeAuditText(ticket: any, opts?: { instance?: string; ci?: unknown; prUrl?: string; ts?: number }): string
export declare function prGateDecision(info: unknown): { action: string; reason: string }
export declare function buildPrReadyText(ticket: any, prUrl: string): string
export declare function pollPrStates(db: any, room: string, deps: { viewPr: any; log?: (m: string) => void; announce?: (room: string, text: string) => void }): Promise<{ merged?: any[] }>
