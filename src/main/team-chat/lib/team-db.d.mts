/**
 * Ambient declarations for the verbatim copy of the wakii.team-chat plugin's
 * team-db.mjs (HOI-59 SF-1). Only exports consumed by the builtin worker are
 * declared; extend as the port grows.
 */
export declare function defaultDbPath(): string
export declare function resolveDbPath(
  env?: string | undefined,
  platform?: string,
  home?: string
): string
export declare function setTeamDbLogger(logger: (message: string) => void): void
export declare function getTeamDb(): unknown | null
export declare function withTeamDb<T>(fn: (db: any) => T): void
export declare function withTeamDbVal<T>(fn: (db: any) => T, fallback: T): T
// HOI-59 SF-4 — team kv cho settings builtin.
export declare function getTeamKv(db: unknown, key: string): unknown
export declare function setTeamKv(db: unknown, key: string, value: unknown): void
export declare function ensureRoom(db: unknown, channel: string): void
export declare function insertMessage(
  db: unknown,
  args: { room: string; from: string; role?: string; text: string; at: number }
): void
export declare function loadRoomsDb(db: unknown): Record<string, Record<string, unknown>>
export declare function loadWorkersDb(db: unknown): Record<string, Record<string, unknown>>
export declare function upsertWorker(
  db: unknown,
  worker: {
    pane: string
    name: string
    room?: string | null
    provider?: string
    agent?: string | null
    worktree?: string | null
    task?: string | null
    run?: string | null
    dispatch?: string | null
    hired_at?: number
  }
): void
export declare function upsertRoom(
  db: unknown,
  room: {
    id: string
    worktree?: string | null
    status?: string
    feature?: string | null
    repo?: string | null
    meta?: string
    created_at?: number
  }
): void
// HOI-59 SF-3 — exports consumed by team-chat-worker-autonomy (verbatim copy
// signatures kept loose: db is node:sqlite DatabaseSync, rows pass through any).
export declare const TICKET_STATES: string[]
export declare const TERMINAL_STATES: string[]
export declare function canTransition(
  from: string,
  to: string,
  extra?: Record<string, unknown>
): boolean
export declare function ticketPriorityRank(priority: unknown): number
export declare function insertTicket(db: unknown, t: Record<string, unknown>): unknown
export declare function getTicket(db: unknown, id: number): any
export declare function listActiveTickets(db: unknown, room: string): any[]
export declare function listQueuedUnclaimedTickets(
  db: unknown,
  room: string,
  opts?: { activeDispatchIds?: string[] | null; limit?: number }
): any[]
export declare function claimRewakeBatch(db: unknown, room: string, tickets: any[]): boolean
export declare function claimTicketNotified(db: unknown, id: number): boolean
export declare function claimTicketAtomic(db: unknown, identifier: string): any
export declare function claimRoomPolicyPosted(db: unknown, room: string): boolean
export declare function bumpCronRespawn(db: unknown, room: string): void
export declare function readCronRespawnAt(db: unknown, room: string): number
export declare function claimTicketStateNotified(
  db: unknown,
  ticketId: number,
  state: string
): boolean
export declare function savePendingAnnounce(
  db: unknown,
  ticketId: number,
  room: string,
  text: string
): void
export declare function listPendingAnnounces(
  db: unknown
): { ticketId: string; room: string; text: string }[]
export declare function clearPendingAnnounce(db: unknown, ticketId: number): void
export declare function listTicketsByStates(db: unknown, room: string, states: string[]): any[]
export declare function archiveDoneTickets(
  db: unknown,
  room: string,
  opts?: { olderThanMs?: number; nowMs?: number }
): number
export declare function listTicketsHistory(
  db: unknown,
  room: string,
  opts?: { archived?: boolean }
): any[]
export declare function hasLiveWorkerForDispatch(
  db: unknown,
  dispatchId: string,
  opts?: { liveMs?: number; nowMs?: number }
): boolean
export declare function transitionTicket(
  db: unknown,
  id: number,
  to: string,
  extra?: Record<string, unknown>
): any
export declare function cancelTicket(db: unknown, identifier: string, reason: string): any
export declare function reopenTicket(db: unknown, identifier: string): any
export declare function stopActiveTickets(db: unknown, room: string): void
export declare function initTeamDb(dbPath?: string): unknown
export declare function liveRegistrationOf(
  db: unknown,
  pane: string,
  opts?: { liveMs?: number; nowMs?: number }
): any
export declare function guardPaneRoomFlip(
  db: unknown,
  pane: string,
  newRoom: string,
  opts?: { nowMs?: number }
): { ok: boolean; reason?: string }
export declare function upsertCaptainRow(
  db: unknown,
  pane: string,
  room: string,
  worktree: string | null,
  opts?: { nowMs?: number }
): { ok: boolean; currentRoom?: string }
export declare function releaseCaptainRows(
  db: unknown,
  room: string,
  opts?: { nowMs?: number }
): void
export declare function cleanupGhostCaptainRows(
  db: unknown,
  opts?: { nowMs?: number; ttlMs?: number }
): number
export declare function getWorkerRow(db: unknown, pane: string): any
export declare function tailMessages(db: unknown, room: string, n?: number): any[]
export declare function takeCommands(db: unknown, limit?: number): any[]
export declare function deleteRoomMessages(db: unknown, room: string): void
export declare function recentPollMessages(
  db: unknown,
  room: string,
  opts?: { sinceMs?: number; limit?: number }
): any[]
export declare function searchMessages(
  db: unknown,
  room: string,
  query: string,
  opts?: { limit?: number }
): any[]
export declare function deleteRoomHard(db: unknown, room: string): void
export declare function syncRoomsFromJson(db: unknown, rooms: Record<string, unknown>): void
export declare function deleteWorker(db: unknown, pane: string): void
export declare function syncWorkersFromJson(db: unknown, reg: Record<string, unknown>): void
export declare function insertEvent(db: unknown, e: Record<string, unknown>): void
export declare function appendLedger(db: unknown, l: Record<string, unknown>): void
export declare function enqueueCommand(db: unknown, action: string, payload: unknown): void
export declare function appendMessageDb(db: unknown, msg: Record<string, unknown>): string
export declare function readTailDb(db: unknown, capBytes?: number): string
export declare function readOlderDb(
  db: unknown,
  channel: string,
  beforeAt: number,
  limit?: number
): any[]
export declare function createPlanGate(
  db: unknown,
  args: {
    worktree: string
    pane: string
    task: string
    room: string
    plan: string
    createdBy: string
    nowMs?: number
  }
): any
export declare function latestGateById(db: unknown, id: string): any
export declare function latestGateForWorktree(db: unknown, worktree: string): any
export declare function approvePlanGate(db: unknown, id: string, nowMs?: number): any
