/** Ambient declarations for the verbatim copy of the plugin's team-db.mjs (HOI-59 SF-3). */
export declare function setTeamDbLogger(fn: ((message: string) => void) | null): void
export declare function withTeamDb<T = void>(fn: (db: any) => T): T
export declare function withTeamDbVal<T>(fn: (db: any) => T, fallback: T): T
export declare function upsertRoom(
  db: any,
  r: { id: string; worktree?: string; status?: string; feature?: string; repo?: string; run?: string; createdAt?: number; meta?: unknown }
): unknown
export declare function upsertRoomFull(db: any, r: any): unknown
export declare function loadRoomsDb(db: any): Record<string, any>
export declare function upsertWorkerFull(db: any, pane: string, e: any): unknown
export declare function loadWorkersDb(db: any): Record<string, any>
export declare function appendMessageDb(db: any, msg: { room: string; from: string; role?: string; text: string; at?: number }): unknown
export declare function readTailDb(db: any, maxJsonBytes?: number): string[]
export declare function readOlderDb(db: any, channel: string, beforeAt: number, limit?: number): string[]
export declare function insertTicket(db: any, t: any): unknown
export declare function listActiveTickets(db: any, room: string): any[]
export declare function listTicketsByStates(db: any, room: string, states: string[]): any[]
export declare function bumpCronRespawn(db: any, room: string): void
export declare function readCronRespawnAt(db: any, room: string): number
export declare function ensureRoom(db: any, room: string): void
export declare function insertTicket(db: any, t: any): unknown
export declare function listQueuedUnclaimedTickets(db: any, room: string, opts?: { activeDispatchIds?: string[] | null }): any[]
export declare function claimRewakeBatch(db: any, room: string, tickets: any[]): boolean
export declare function claimRoomPolicyPosted(db: any, room: string): boolean
export declare function claimTicketNotified(db: any, id: number): boolean
export declare function claimTicketStateNotified(db: any, ticketId: number, state: string): boolean
export declare function savePendingAnnounce(db: any, ticketId: number, room: string, text: string): void
export declare function listPendingAnnounces(db: any): any[]
export declare function clearPendingAnnounce(db: any, ticketId: number): void
export declare function archiveDoneTickets(db: any, room: string, opts?: { maxAgeMs?: number }): void
export declare function upsertCaptainRow(db: any, pane: string, room: string, worktree: string): { ok: boolean; currentRoom?: string }
export declare function guardPaneRoomFlip(db: any, pane: string, room: string): { ok: boolean; currentRoom?: string }
export declare function cleanupGhostCaptainRows(db: any): void
export declare function releaseCaptainRows(db: any, room: string): void
export declare function loadAutonomySets(db: any): { policyPosted: string[]; wakingRooms: [string, number][] }
export declare function saveAutonomySets(db: any, sets: { policyPosted?: string[]; wakingRooms?: [string, number][] }): void
export declare const resolveDbPath: (env?: string, platform?: string, home?: string) => string
export declare const defaultDbPath: () => string
