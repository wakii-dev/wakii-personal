// Rooms panel list builder — extracted from team-chat-worker-tick.ts (lint
// max-lines 300): pure helper, no I/O — same shape as the plugin's
// main.mjs rooms publish (panel slot contract unchanged).
export type PanelRoomEntry = {
  id: string
  status: string
  feature: string | null
  run: string | null
  meta: Record<string, unknown> | null
  msgs: number
  lastAt: number
}

/** Build the `team.chat.rooms` panel tab list from DB rooms + channels seen in tail. */
export function buildRoomsList(
  rooms: Record<string, Record<string, unknown>>,
  tail: string[]
): PanelRoomEntry[] {
  const seen = new Map<string, number>()
  for (const line of tail) {
    try {
      const m = JSON.parse(line) as { channel?: string }
      if (m.channel) {
        seen.set(m.channel, (seen.get(m.channel) || 0) + 1)
      }
    } catch {
      // skip broken line
    }
  }
  const lastAtOf = (channel: string): number => {
    let max = 0
    for (const line of tail) {
      try {
        const m = JSON.parse(line) as { channel?: string; at?: number }
        if (m.channel === channel && typeof m.at === 'number' && m.at > max) {
          max = m.at
        }
      } catch {
        // skip broken line
      }
    }
    return max
  }
  return [...new Set([...Object.keys(rooms), ...seen.keys()])]
    .filter((c) =>
      c === 'general'
        ? !(rooms[c] && rooms[c].status === 'deleted')
        : Boolean(rooms[c] && rooms[c].status === 'open')
    )
    .map((c) => ({
      id: c,
      status: rooms[c] ? String(rooms[c].status) : 'open',
      feature: rooms[c] && rooms[c].feature ? String(rooms[c].feature) : null,
      run: rooms[c] && rooms[c].run ? String(rooms[c].run) : null,
      meta: rooms[c] || null,
      msgs: seen.get(c) || 0,
      lastAt: lastAtOf(c)
    }))
    .sort((a, b) => (a.id === 'general' ? -1 : b.id === 'general' ? 1 : b.lastAt - a.lastAt))
}
