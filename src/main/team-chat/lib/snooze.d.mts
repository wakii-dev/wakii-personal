/** Ambient declarations for the verbatim copy of the plugin's snooze.mjs (HOI-71). */
type SnoozeDb = {
  prepare: (sql: string) => {
    run: (...params: unknown[]) => unknown
    get: (...params: unknown[]) => unknown
    all: (...params: unknown[]) => unknown[]
  }
}
export type SnoozeEntry = {
  id: string
  room: string
  text: string
  dueAt: number
  reason?: string
  createdAt?: number
}
export type SnoozeCommand =
  | { action: 'set'; id: string; dueMs?: number; dueAt?: number; reason: string }
  | { action: 'list' }
  | { action: 'cancel'; id: string }

export declare const SNOOZE_PREFIX: string
export declare const SNOOZE_CLAIM_TTL_MS: number
export declare function parseSnoozeCommand(text: unknown, nowMs?: number): SnoozeCommand | null
export declare function snoozeSet(
  db: SnoozeDb,
  room: string,
  id: string,
  dueAt: number,
  text: string,
  reason?: string
): void
export declare function snoozeList(db: SnoozeDb, room: string): SnoozeEntry[]
export declare function snoozeCancel(db: SnoozeDb, room: string, id: string): boolean
export declare function dueSnoozes(db: SnoozeDb, nowMs: number): SnoozeEntry[]
export declare function shouldPushSnooze(
  db: SnoozeDb,
  room: string,
  snooze: SnoozeEntry,
  nowMs: number
): boolean
export declare function claimSnoozeFired(
  db: SnoozeDb,
  room: string,
  id: string,
  nowMs?: number
): boolean
export declare function releaseSnoozeFired(db: SnoozeDb, room: string, id: string): void
