/** Ambient declarations for the verbatim copy of the plugin's linear-state.mjs (HOI-59 SF-3). */
export declare function linearStateFor(ticket: any): string
export declare function linearSyncKey(ticketId: number, state: string): string
export declare function syncLinearTicketState(ticket: any, opts: { linearState?: string; room?: string; commentText?: string; kvClaim?: (key: string) => Promise<boolean> | boolean; kvSet?: (key: string, v: unknown) => Promise<void> | void; log?: (m: string) => void }): Promise<void>
export declare function buildLinearDoneComment(ticket: any, room: string): string
