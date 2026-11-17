export declare function bumpCronRespawn(db: unknown, room: string): void
export declare function readCronRespawnAt(db: unknown, room: string): number
export declare function savePendingAnnounce(db: unknown, ticketId: string, room: string, text: string): void
export declare function listPendingAnnounces(db: unknown): Array<{ key: string; value: string }>
export declare function clearPendingAnnounce(db: unknown, ticketId: string): void
export declare function listTicketsByStates(db: unknown, room: string, states: Array<string>): Array<unknown>
export declare function archiveDoneTickets(db: unknown, room: string, opts?: { olderThanMs?: number; nowMs?: number }): number
