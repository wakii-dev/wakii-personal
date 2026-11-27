// HOI-71 round 2 — snooze push section cho builtin tick (plugin tick chết từ
// SF-3; wiring plugin main.mjs vẫn giữ trên branch hoi71-snooze để parity nếu
// plugin quay lại). Log ic lib/snooze.mjs là bản verbatim copy của plugin lib
// (1 nguồn logic, test logic nằm ở plugin lib/snooze.test.mjs). 1 DB pass:
// shouldPushSnooze + claimSnoozeFired nguyên tử → appendLine từ captain → xoá
// entry + nhả claim; appendLine fail → nhả claim cho tick kế retry.
import { appendLine } from './lib/bus.mjs'
import { loadRoomsDb, withTeamDb, withTeamDbVal } from './lib/team-db.mjs'
import {
  claimSnoozeFired,
  dueSnoozes,
  releaseSnoozeFired,
  shouldPushSnooze,
  snoozeCancel
} from './lib/snooze.mjs'

// Throttle 60s in-memory như pending retry của plugin (tick 2s không đôn DB).
export const SNOOZE_PUSH_THROTTLE_MS = 60_000

// Gate cho tick (tick.ts sát trần max-lines 300): throttle + push 1 dòng call.
export async function maybeSnoozePush(
  state: { lastSnoozePushAt: number },
  log: (message: string) => void
): Promise<void> {
  if (Date.now() - state.lastSnoozePushAt < SNOOZE_PUSH_THROTTLE_MS) {
    return
  }
  state.lastSnoozePushAt = Date.now()
  await pushDueSnoozes(log)
}

type SnoozeEntry = { room: string; id: string; text: string; reason?: string }

export async function pushDueSnoozes(
  log: (message: string) => void,
  nowMs = Date.now()
): Promise<void> {
  let rooms: Record<string, Record<string, unknown>> = {}
  try {
    withTeamDb((db) => {
      rooms = loadRoomsDb(db)
    })
  } catch {
    return // rooms DB hỏng → tick kế thử lại
  }
  const due = withTeamDbVal((db) => dueSnoozes(db, nowMs), [] as SnoozeEntry[])
  for (const s of due) {
    const room = (rooms[s.room] ?? {}) as { status?: unknown }
    if (room.status !== 'open') {
      continue
    }
    const ok = withTeamDbVal((db) => {
      if (!shouldPushSnooze(db, s.room, s, nowMs)) {
        return false
      }
      return claimSnoozeFired(db, s.room, s.id, nowMs)
    }, false)
    if (!ok) {
      continue
    }
    try {
      await appendLine({
        from: 'captain',
        role: 'captain',
        channel: s.room,
        text: `⏰ Snooze ${s.id}: ${s.text}${s.reason ? ` — ${s.reason}` : ''}`
      })
      withTeamDb((db) => {
        snoozeCancel(db, s.room, s.id)
        releaseSnoozeFired(db, s.room, s.id)
      })
      log(`[snooze] room #${s.room} đã nhắc lại ${s.id}`)
    } catch {
      withTeamDb((db) => releaseSnoozeFired(db, s.room, s.id))
    }
  }
}
