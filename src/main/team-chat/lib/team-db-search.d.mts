/** Ambient declarations for team-db-search.mjs (HOI-64 — move-only from team-db.mjs). */
export declare function searchMessages(
  db: unknown,
  room: string,
  query: string,
  opts?: { limit?: number; sender?: string; kind?: string; since?: number; until?: number }
): {
  id: number
  sender: string
  role: string | null
  kind: string | null
  text: string
  ts: number
}[]
