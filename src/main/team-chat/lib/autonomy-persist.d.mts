/** Ambient declarations for the verbatim copy of the plugin's autonomy-persist.mjs (HOI-59 SF-3). */
export declare const AUTONOMY_SETS_KEY: string
export declare function saveAutonomySets(
  db: unknown,
  sets: { policyPosted?: string[]; wakingRooms?: [string, number][] }
): void
export declare function loadAutonomySets(db: unknown): {
  policyPosted: string[]
  wakingRooms: [string, number][]
}
export declare function freshWakeRooms(
  entries: [string, number][],
  now?: number,
  maxAgeMs?: number
): [string, number][]
