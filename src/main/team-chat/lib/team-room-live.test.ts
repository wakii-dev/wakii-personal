// Item 6 — room live snapshot: contract test trên DB tạm thật (parity
// worker-profile.test). Seats từ workers sống + ghế bot kv; problems từ tickets
// blocked/lỗi + gates pending; events ticket.timeline map text + severity,
// sinceEventId chặn replay.
import { cleanupTeamChatWorkerTestEnv } from '../team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'

type TestDb = {
  prepare: (sql: string) => {
    run: (...p: unknown[]) => unknown
    all: (...p: unknown[]) => Record<string, unknown>[]
  }
}

type LiveModule = {
  roomLiveSnapshot: (
    db: TestDb,
    room: string,
    opts?: { sinceEventId?: number; eventLimit?: number }
  ) => {
    seats: { name: string; agent: string; state: string; task: string }[]
    problems: { kind: string; title: string; severity: string }[]
    events: { id: number; text: string; severity: string }[]
  }
}

const T0 = 1_795_000_000_000

async function withDb(fn: (db: TestDb) => void): Promise<void> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: team-db.mjs không có .d.ts; shape khớp contract test worker-profile.test dùng cùng cách.
  const teamDb = (await import('./team-db.mjs')) as {
    withTeamDb: (fn: (db: TestDb) => void) => void
  }
  teamDb.withTeamDb((db) => fn(db))
}

async function snapshot(room: string, opts?: { sinceEventId?: number }) {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: team-room-live.mjs không có .d.ts; shape khớp type LiveModule khai tại đầu file.
  const mod = (await import('./team-room-live.mjs')) as LiveModule
  let out!: ReturnType<LiveModule['roomLiveSnapshot']>
  await withDb((db) => {
    out = mod.roomLiveSnapshot(db, room, opts)
  })
  return out
}

async function seedRoom(room: string): Promise<void> {
  await withDb((db) => {
    db.prepare('INSERT OR IGNORE INTO rooms (id, status, created_at) VALUES (?, ?, ?)').run(
      room,
      'open',
      T0
    )
  })
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('roomLiveSnapshot (item 6 room live)', () => {
  it('seats: worker sống có task = working, không task = idle; ghế bot kv idle', async () => {
    await seedRoom('hq')
    await withDb((db) => {
      db.prepare(
        'INSERT INTO workers (pane, name, room, provider, agent, task, hired_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run('p1', 'smith', 'hq', 'claude', 'claude', 'merge nhánh hoi-28', T0)
      db.prepare(
        'INSERT INTO workers (pane, name, room, provider, hired_at) VALUES (?, ?, ?, ?, ?)'
      ).run('p2', 'scout', 'hq', 'claude', T0)
      db.prepare('INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)').run(
        'team.chat.botseat.hq.weaver',
        JSON.stringify('bot-weaver-1'),
        T0
      )
    })
    const live = await snapshot('hq')
    const smith = live.seats.find((s) => s.name === 'smith')
    const scout = live.seats.find((s) => s.name === 'scout')
    const weaver = live.seats.find((s) => s.name === 'weaver')
    expect(smith).toMatchObject({ state: 'working', task: 'merge nhánh hoi-28' })
    expect(scout).toMatchObject({ state: 'idle', task: '' })
    expect(weaver).toMatchObject({ state: 'idle', agent: 'bot' })
    // Filter theo room main-side: room khác không lộ (gate b).
    await withDb((db) => {
      db.prepare('INSERT OR IGNORE INTO rooms (id, status, created_at) VALUES (?, ?, ?)').run(
        'khac',
        'open',
        T0
      )
      db.prepare(
        'INSERT INTO workers (pane, name, room, provider, task, hired_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run('px', 'worker-room-khac', 'khac', 'claude', 'việc phòng khác', T0)
    })
    const other = await snapshot('khac')
    expect(other.seats.map((s) => s.name)).toEqual(['worker-room-khac'])
  })

  it('problems: ticket blocked + ticket lỗi + gate pending', async () => {
    await seedRoom('hq')
    await withDb((db) => {
      db.prepare(
        "INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, last_error, created_at, updated_at) VALUES ('t1','hq','linear','L1','HOI-28','merge nhóm B','blocked',NULL,?,?)"
      ).run(T0, T0)
      db.prepare(
        "INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, last_error, created_at, updated_at) VALUES ('t2','hq','linear','L2','HOI-30','verify','building','typecheck đỏ',?,?)"
      ).run(T0, T0)
      db.prepare(
        "INSERT INTO tickets (id, room, provider, issue_id, identifier, title, status, created_at, updated_at) VALUES ('t3','hq','linear','L3','HOI-31','xong','done',?,?)"
      ).run(T0, T0)
      db.prepare(
        "INSERT INTO gates (id, kind, worktree, room, task, status, created_at) VALUES ('g1','plan','/wt','hq','plan HOI-40','pending',?)"
      ).run(T0)
      db.prepare(
        "INSERT INTO gates (id, kind, worktree, room, task, status, created_at) VALUES ('g2','plan','/wt','hq','plan HOI-41','approved',?)"
      ).run(T0)
    })
    const live = await snapshot('hq')
    const kinds = live.problems.map((p) => p.kind)
    expect(kinds).toContain('ticket-blocked')
    expect(kinds).toContain('ticket-error')
    expect(kinds).toContain('gate-pending')
    expect(kinds.filter((k) => k === 'gate-pending')).toHaveLength(1)
    expect(live.problems.every((p) => p.severity === 'blocker')).toBe(true)
    expect(live.problems.some((p) => p.title.includes('HOI-28'))).toBe(true)
    // Ticket done không thành vấn đề.
    expect(live.problems.some((p) => p.title.includes('HOI-31'))).toBe(false)
  })

  it('events: handoff + stage map severity; sinceEventId chỉ trả event mới hơn', async () => {
    await seedRoom('hq')
    await withDb((db) => {
      db.prepare(
        "INSERT INTO events (kind, room, payload, ts) VALUES ('ticket.timeline','hq',?,?)"
      ).run(JSON.stringify({ ticket: 'HOI-28', stage: 'handoff', actor: 'smith' }), T0)
      db.prepare(
        "INSERT INTO events (kind, room, payload, ts) VALUES ('ticket.timeline','hq',?,?)"
      ).run(JSON.stringify({ ticket: 'HOI-30', stage: 'blocked', from: 'building' }), T0 + 1)
      db.prepare(
        "INSERT INTO events (kind, room, payload, ts) VALUES ('ticket.timeline','hq',?,?)"
      ).run(JSON.stringify({ ticket: 'HOI-31', stage: 'done', from: 'review' }), T0 + 2)
    })
    const all = await snapshot('hq')
    expect(all.events.map((e) => e.text)).toEqual([
      'HOI-28: @smith nhận việc',
      'HOI-30: → blocked (từ building)',
      'HOI-31: → done (từ review)'
    ])
    expect(all.events.map((e) => e.severity)).toEqual(['info', 'blocker', 'info'])
    const since = await snapshot('hq', { sinceEventId: all.events[0].id })
    expect(since.events.map((e) => e.id)).toEqual(all.events.slice(1).map((e) => e.id))
  })
})
