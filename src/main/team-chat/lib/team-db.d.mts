/**
 * Ambient declarations for the verbatim copy of the wakii.team-chat plugin's
 * team-db.mjs (HOI-59 SF-1). Only exports consumed by the builtin worker are
 * declared; extend as the port grows.
 */
export declare function defaultDbPath(): string
export declare function resolveDbPath(env?: string | undefined, platform?: string, home?: string): string
export declare function setTeamDbLogger(logger: (message: string) => void): void
export declare function getTeamDb(): unknown | null
export declare function withTeamDb<T>(fn: (db: unknown) => T): void
export declare function withTeamDbVal<T>(fn: (db: unknown) => T, fallback: T): T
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
  room: { id: string; worktree?: string | null; status?: string; feature?: string | null; repo?: string | null; meta?: string; created_at?: number }
): void
export declare function listActiveTickets(db: unknown, room: string): Array<Record<string, unknown>>
export declare function listTicketsByStates(db: unknown, room: string, states: string[]): Array<Record<string, unknown>>
export declare function getTeamKv(db: unknown, key: string): unknown
export declare function setTeamKv(db: unknown, key: string, value: unknown): void
