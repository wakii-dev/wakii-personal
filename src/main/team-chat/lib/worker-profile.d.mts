/** Ambient declarations for worker-profile.mjs (HOI-69 — worker profile aggregate). */
type ProfileDb = {
  prepare: (sql: string) => {
    run: (...params: unknown[]) => unknown
    get: (...params: unknown[]) => { c?: number } | undefined
    all: (...params: unknown[]) => Record<string, unknown>[]
  }
}
export type WorkerViolations = { stuck: number; selfCommit: number; missedAck: number }
export type WorkerProfile = {
  done: number
  passRate: number | null
  avgTicketMinutes: number | null
  violations: WorkerViolations
}
export declare function aggregateWorkerProfile(
  db: ProfileDb,
  room: string,
  name: string
): WorkerProfile
