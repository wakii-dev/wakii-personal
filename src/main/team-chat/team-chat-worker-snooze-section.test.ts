// HOI-71 round 2 — snooze push qua builtin tick (plugin tick chết từ SF-3).
// Contract test trên DB tạm THẬT (pattern team-chat-worker-room-cmd.test.ts):
// đủ điều kiện → 1 tin ⏰ captain + xoá entry; lane bận / room bận giữ entry;
// claim fired chặn push thứ 2; room closed bỏ qua; runTeamChatTick wiring.
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { pushDueSnoozes, SNOOZE_PUSH_THROTTLE_MS } from './team-chat-worker-snooze-section'
import { runTeamChatTick, createTeamChatTickState } from './team-chat-worker-tick'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import { setOrcaRunner } from './team-chat-worker-publishers'
import { snoozeSet, claimSnoozeFired } from './lib/snooze.mjs'

// Publishers must never hit the real orca CLI in tests (tick.test.ts parity).
setOrcaRunner(async (args) =>
  args[0] === 'worktree'
    ? JSON.stringify({ result: { worktrees: [{ path: '/workspaces/repo/wt/a' }] } })
    : JSON.stringify({ result: { terminals: [{ handle: 'cap1' }] } })
)

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

function fakeBridge(seed: Record<string, unknown> = {}): FakeBridge & TeamChatStorageBridge {
  const store = new Map<string, unknown>(Object.entries(seed))
  const bridge = {
    store,
    get: async (key: string) => (store.has(key) ? { value: store.get(key) } : { value: null }),
    set: async (key: string, value: unknown) => {
      store.set(key, value)
    },
    deleteKey: async (key: string) => {
      store.delete(key)
    },
    keys: async () => [...store.keys()],
    onTailChanged: () => {}
  }
  return bridge
}
type FakeBridge = { store: Map<string, unknown> }

type TestDb = {
  prepare: (sql: string) => {
    run: (...p: unknown[]) => unknown
    get: (...p: unknown[]) => unknown
    all: (...p: unknown[]) => unknown[]
  }
}
type TeamDbModule = {
  withTeamDb: (fn: (db: TestDb) => void) => void
  upsertRoom: (db: TestDb, r: Record<string, unknown>) => unknown
  insertMessage: (db: TestDb, m: Record<string, unknown>) => unknown
  insertTicket: (db: TestDb, t: Record<string, unknown>) => { id: string }
  transitionTicket: (db: TestDb, id: string, to: string) => unknown
}
const teamDb = (await import('./lib/team-db.mjs')) as unknown as TeamDbModule

const NOW = Date.now()
const MIN = 60_000

function seedRoom(channel: string, status = 'open'): void {
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id: channel, worktree: '/tmp/wt', status })
  })
}

function seedSnooze(room: string, id: string, dueAt: number, reason = ''): void {
  teamDb.withTeamDb((db) => {
    snoozeSet(db, room, id, dueAt, `Việc ${id}`, reason)
  })
}

function roomMessages(room: string): { from: string; text: string }[] {
  let out: { from: string; text: string }[] = []
  teamDb.withTeamDb((db) => {
    const rows = db
      .prepare('SELECT sender, payload FROM messages WHERE room = ? ORDER BY id')
      .all(room) as {
      sender: string
      payload: string
    }[]
    out = rows.map((r) => {
      let text = ''
      try {
        text = String(JSON.parse(r.payload).text || '')
      } catch {
        text = ''
      }
      return { from: r.sender, text }
    })
  })
  return out
}

function snoozeCount(room: string): number {
  let n = 0
  teamDb.withTeamDb((db) => {
    const rows = db
      .prepare(
        "SELECT key FROM kv WHERE key LIKE 'team.chat.snooze.%' AND key NOT LIKE 'team.chat.snooze.fired.%'"
      )
      .all() as { key: string }[]
    n = rows.filter((r) => r.key.startsWith(`team.chat.snooze.${room}.`)).length
  })
  return n
}

function seedLaneBusy(room: string): void {
  teamDb.withTeamDb((db) => {
    const t = teamDb.insertTicket(db, {
      room,
      provider: 'linear',
      issueId: 'i-1',
      identifier: 'HOI-99',
      title: 'đang building'
    })
    teamDb.transitionTicket(db, t.id, 'planning')
    teamDb.transitionTicket(db, t.id, 'building')
  })
}

describe('HOI-71 builtin snooze push — pushDueSnoozes', () => {
  it('đủ điều kiện → 1 tin ⏰ captain trong DB + xoá entry + nhả claim', async () => {
    seedRoom('orca')
    seedSnooze('orca', 'HOI-71', NOW - MIN, 'chờ CI')
    await pushDueSnoozes(() => {}, NOW)
    const msgs = roomMessages('orca').filter((m) => m.text.includes('⏰ Snooze HOI-71'))
    expect(msgs).toHaveLength(1)
    expect(msgs[0].from).toBe('captain')
    expect(msgs[0].text).toContain('Việc HOI-71')
    expect(msgs[0].text).toContain('chờ CI')
    expect(snoozeCount('orca')).toBe(0)
  })

  it('đến hạn nhưng lane bận (ticket building) → KHÔNG đẩy, giữ entry', async () => {
    seedRoom('busy-lane')
    seedLaneBusy('busy-lane')
    seedSnooze('busy-lane', 'HOI-71', NOW - MIN)
    await pushDueSnoozes(() => {}, NOW)
    expect(roomMessages('busy-lane').filter((m) => m.text.includes('⏰'))).toHaveLength(0)
    expect(snoozeCount('busy-lane')).toBe(1)
  })

  it('lane rảnh nhưng room bận (captain < 10p) → KHÔNG đẩy', async () => {
    seedRoom('busy-room')
    teamDb.withTeamDb((db) => {
      teamDb.insertMessage(db, {
        room: 'busy-room',
        from: 'captain',
        role: 'captain',
        text: 'đang làm',
        at: NOW - 5 * MIN
      })
    })
    seedSnooze('busy-room', 'HOI-71', NOW - MIN)
    await pushDueSnoozes(() => {}, NOW)
    expect(roomMessages('busy-room').filter((m) => m.text.includes('⏰'))).toHaveLength(0)
    expect(snoozeCount('busy-room')).toBe(1)
  })

  it('claim fired đứng trước → push bỏ qua (tick host thứ 2 không đẩy đè)', async () => {
    seedRoom('claimed')
    seedSnooze('claimed', 'HOI-71', NOW - MIN)
    teamDb.withTeamDb((db) => {
      claimSnoozeFired(db, 'claimed', 'HOI-71', NOW)
    })
    await pushDueSnoozes(() => {}, NOW)
    expect(roomMessages('claimed').filter((m) => m.text.includes('⏰'))).toHaveLength(0)
    expect(snoozeCount('claimed')).toBe(1)
  })

  it('room closed → bỏ qua, giữ entry', async () => {
    seedRoom('closed-room', 'closed')
    seedSnooze('closed-room', 'HOI-71', NOW - MIN)
    await pushDueSnoozes(() => {}, NOW)
    expect(roomMessages('closed-room').filter((m) => m.text.includes('⏰'))).toHaveLength(0)
    expect(snoozeCount('closed-room')).toBe(1)
  })

  it('throttle < 60s: tick 2 không re-push entry mới (state chặn)', async () => {
    expect(SNOOZE_PUSH_THROTTLE_MS).toBeGreaterThan(0)
    const state = createTeamChatTickState()
    seedRoom('orca')
    seedSnooze('orca', 'HOI-71', Date.now() - MIN)
    await runTeamChatTick(fakeBridge(), state)
    expect(state.lastSnoozePushAt).toBeGreaterThan(0)
    expect(roomMessages('orca').filter((m) => m.text.includes('⏰'))).toHaveLength(1)
    // Entry mới ghi SAU tick 1 — tick 2 trong cửa sổ throttle không quét.
    seedSnooze('orca', 'HOI-72', Date.now() - MIN)
    await runTeamChatTick(fakeBridge(), state)
    expect(roomMessages('orca').filter((m) => m.text.includes('⏰'))).toHaveLength(1)
  })
})
