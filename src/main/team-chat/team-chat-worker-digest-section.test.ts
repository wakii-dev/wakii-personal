// HOI-63 — daily digest qua builtin tick. Contract test trên DB tạm THẬT
// (pattern team-chat-worker-snooze-section.test.ts): đủ 24h + có hoạt động →
// 1 tin 📊 captain đúng số liệu; không hoạt động → chỉ cập mốc không post;
// chưa đủ 24h → noop; 2 tick liền → chỉ 1 tin (mốc chặn).
import { cleanupTeamChatWorkerTestEnv } from './team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'
import { DIGEST_SCAN_THROTTLE_MS, runDailyDigests } from './team-chat-worker-digest-section'
import { runTeamChatTick, createTeamChatTickState } from './team-chat-worker-tick'
import type { TeamChatStorageBridge } from './team-chat-protocol'
import { setOrcaRunner } from './team-chat-worker-publishers'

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
const H = 3_600_000
const MIN = 60_000

function seedRoom(channel: string, status = 'open'): void {
  teamDb.withTeamDb((db) => {
    teamDb.upsertRoom(db, { id: channel, worktree: '/tmp/wt', status })
  })
}

function seedMsg(room: string, from: string, role: string, at: number): void {
  teamDb.withTeamDb((db) => {
    teamDb.insertMessage(db, { room, from, role, text: `tin ${role} ${from}`, at })
  })
}

function seedTicketFlipped(room: string, identifier: string): void {
  teamDb.withTeamDb((db) => {
    const t = teamDb.insertTicket(db, {
      room,
      provider: 'linear',
      issueId: `i-${identifier}`,
      identifier,
      title: `việc ${identifier}`
    })
    teamDb.transitionTicket(db, t.id, 'planning')
    teamDb.transitionTicket(db, t.id, 'building')
  })
}

function roomMessages(room: string): { from: string; text: string }[] {
  let out: { from: string; text: string }[] = []
  teamDb.withTeamDb((db) => {
    const rows = db
      .prepare('SELECT sender, payload FROM messages WHERE room = ? ORDER BY id')
      .all(room) as { sender: string; payload: string }[]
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

function digestMarkAt(room: string): number {
  let at = 0
  teamDb.withTeamDb((db) => {
    const r = db.prepare('SELECT value FROM kv WHERE key = ?').get(`team.chat.digest.${room}`) as {
      value: string
    } | null
    if (r) {
      at = Number(JSON.parse(r.value).lastAt || 0)
    }
  })
  return at
}

describe('HOI-63 daily digest — runDailyDigests', () => {
  it('đủ 24h + có hoạt động → 1 tin 📊 captain đúng số liệu + cập mốc', async () => {
    seedRoom('orca')
    // 24h qua: owner 2, worker 3, captain 1, system 1; ticket đổi trạng thái 2
    seedMsg('orca', 'owner', 'owner', NOW - 2 * H)
    seedMsg('orca', 'owner', 'owner', NOW - 3 * H)
    seedMsg('orca', 'weaver', 'worker', NOW - 4 * H)
    seedMsg('orca', 'mason', 'worker', NOW - 5 * H)
    seedMsg('orca', 'scout', 'worker', NOW - 20 * H)
    seedMsg('orca', 'captain', 'captain', NOW - 6 * H)
    seedMsg('orca', 'system', 'system', NOW - 7 * H)
    // tin cũ >24h — không đếm
    seedMsg('orca', 'ghost', 'worker', NOW - 25 * H)
    seedTicketFlipped('orca', 'HOI-61')
    seedTicketFlipped('orca', 'HOI-62')
    teamDb.withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        'team.chat.digest.orca',
        JSON.stringify({ lastAt: NOW - 25 * H }),
        NOW - 25 * H
      )
    })
    await runDailyDigests(() => {}, NOW)
    const msgs = roomMessages('orca').filter((m) => m.text.includes('📊'))
    expect(msgs).toHaveLength(1)
    expect(msgs[0].from).toBe('captain')
    expect(msgs[0].text).toContain('owner 2')
    expect(msgs[0].text).toContain('worker 3')
    expect(msgs[0].text).toContain('captain 1')
    expect(msgs[0].text).toContain('system 1')
    expect(msgs[0].text).toContain('ticket đổi trạng thái: 2')
    expect(msgs[0].text).toContain('owner(2), captain(1), mason(1)')
    expect(digestMarkAt('orca')).toBe(NOW)
  })

  it('đủ 24h nhưng không hoạt động → chỉ cập mốc, KHÔNG post', async () => {
    seedRoom('quiet')
    teamDb.withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        'team.chat.digest.quiet',
        JSON.stringify({ lastAt: NOW - 30 * H }),
        NOW - 30 * H
      )
    })
    await runDailyDigests(() => {}, NOW)
    expect(roomMessages('quiet').filter((m) => m.text.includes('📊'))).toHaveLength(0)
    expect(digestMarkAt('quiet')).toBe(NOW)
  })

  it('chưa đủ 24h → noop, mốc giữ nguyên', async () => {
    seedRoom('fresh')
    teamDb.withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        'team.chat.digest.fresh',
        JSON.stringify({ lastAt: NOW - 2 * H }),
        NOW - 2 * H
      )
    })
    seedMsg('fresh', 'owner', 'owner', NOW - 1 * H)
    await runDailyDigests(() => {}, NOW)
    expect(roomMessages('fresh').filter((m) => m.text.includes('📊'))).toHaveLength(0)
    teamDb.withTeamDb((db) => {
      const r = db.prepare('SELECT value FROM kv WHERE key = ?').get('team.chat.digest.fresh') as {
        value: string
      }
      expect(JSON.parse(r.value).lastAt).toBe(NOW - 2 * H)
    })
  })

  it('room chưa có mốc → seed mốc lần đầu, không post bậy', async () => {
    seedRoom('newbie')
    seedMsg('newbie', 'owner', 'owner', NOW - 1 * H)
    await runDailyDigests(() => {}, NOW)
    expect(roomMessages('newbie').filter((m) => m.text.includes('📊'))).toHaveLength(0)
    expect(digestMarkAt('newbie')).toBe(NOW)
  })

  it('room closed → bỏ qua', async () => {
    seedRoom('closed-room', 'closed')
    teamDb.withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        'team.chat.digest.closed-room',
        JSON.stringify({ lastAt: NOW - 30 * H }),
        NOW - 30 * H
      )
    })
    seedMsg('closed-room', 'owner', 'owner', NOW - 2 * H)
    await runDailyDigests(() => {}, NOW)
    expect(roomMessages('closed-room').filter((m) => m.text.includes('📊'))).toHaveLength(0)
    expect(digestMarkAt('closed-room')).toBe(NOW - 30 * H) // skip, mốc nguyên
  })

  it('throttle < 15 phút: tick wiring set mốc state + tick 2 không quét lại', async () => {
    expect(DIGEST_SCAN_THROTTLE_MS).toBe(15 * MIN)
    const state = createTeamChatTickState()
    expect(state.lastDigestAt).toBe(0)
    seedRoom('wired')
    await runTeamChatTick(fakeBridge(), state)
    expect(state.lastDigestAt).toBeGreaterThan(0)
    // tick 2 trong cửa sổ throttle 15' không quét DB (state.lastDigestAt chặn).
    const stamp = state.lastDigestAt
    await runTeamChatTick(fakeBridge(), state)
    expect(state.lastDigestAt).toBe(stamp)
  })

  it('2 tick liền (quá throttle) → chỉ 1 tin digest', async () => {
    seedRoom('twice')
    seedMsg('twice', 'owner', 'owner', NOW - 2 * H)
    teamDb.withTeamDb((db) => {
      db.prepare('INSERT OR REPLACE INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        'team.chat.digest.twice',
        JSON.stringify({ lastAt: NOW - 25 * H }),
        NOW - 25 * H
      )
    })
    await runDailyDigests(() => {}, NOW)
    await runDailyDigests(() => {}, NOW + 16 * MIN)
    expect(roomMessages('twice').filter((m) => m.text.includes('📊'))).toHaveLength(1)
  })
})
