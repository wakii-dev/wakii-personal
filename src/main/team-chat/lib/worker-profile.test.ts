// HOI-69 — worker profile: lịch sử hiệu suất click-tên. Aggregate thuần đọc
// team-chat.db (messages DONE + kv watchdog): DONE count theo sender, pass-rate
// lần đầu (rework = captain báo deviation/redo sau DONE cùng ticket code),
// avg time/ticket (DONE.ts − tin đầu tiên nhắc code), violations (STUCK kv
// worker.<name>, self-commit = tin worker nhắc commit, quên ACK = RECEIPT
// fallback tên worker). Contract test trên DB tạm thật (parity room-cmd test).
import { cleanupTeamChatWorkerTestEnv } from '../team-chat-worker-test-env'
import { afterAll, describe, expect, it } from 'vitest'

type TestDbRow = Record<string, unknown>
type TeamDbModule = {
  withTeamDb: (
    fn: (db: {
      prepare: (sql: string) => {
        run: (...p: unknown[]) => unknown
        get: (...p: unknown[]) => TestDbRow | undefined
        all: (...p: unknown[]) => TestDbRow[]
      }
    }) => void
  ) => void
}
type ProfileModule = {
  aggregateWorkerProfile: (
    db: unknown,
    room: string,
    name: string
  ) => {
    done: number
    passRate: number | null
    avgTicketMinutes: number | null
    violations: { stuck: number; selfCommit: number; missedAck: number }
  }
}

const MIN = 60_000
const T0 = 1_795_000_000_000

async function withDb(fn: (db: unknown) => void): Promise<void> {
  const teamDb = (await import('./team-db.mjs')) as TeamDbModule
  teamDb.withTeamDb((db) => fn(db))
}

async function seedMsg(
  room: string,
  sender: string,
  role: string,
  text: string,
  ts: number
): Promise<void> {
  // FK messages.room→rooms(id) — thiếu rooms row insert bị withTeamDb nuốt lỗi.
  await withDb((db) => {
    ;(
      db as {
        prepare: (sql: string) => { run: (...p: unknown[]) => unknown }
      }
    )
      .prepare('INSERT OR IGNORE INTO rooms (id, status, created_at) VALUES (?, ?, ?)')
      .run(room, 'open', T0)
  })
  await withDb((db) => {
    ;(
      db as {
        prepare: (sql: string) => { run: (...p: unknown[]) => unknown }
      }
    )
      .prepare(
        'INSERT INTO messages (room, sender, role, kind, payload, ts) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(room, sender, role, 'text', JSON.stringify({ text }), ts)
  })
}

async function seedKv(key: string): Promise<void> {
  await withDb((db) => {
    ;(
      db as {
        prepare: (sql: string) => { run: (...p: unknown[]) => unknown }
      }
    )
      .prepare('INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)')
      .run(key, JSON.stringify({ at: T0 }), T0)
  })
}

async function profileOf(
  room: string,
  name: string
): Promise<ReturnType<ProfileModule['aggregateWorkerProfile']>> {
  const mod = (await import('./worker-profile.mjs')) as ProfileModule
  let out!: ReturnType<ProfileModule['aggregateWorkerProfile']>
  await withDb((db) => {
    out = mod.aggregateWorkerProfile(db, room, name)
  })
  return out
}

afterAll(() => {
  cleanupTeamChatWorkerTestEnv()
})

describe('aggregateWorkerProfile (HOI-69) — 4 số liệu từ DB thật', () => {
  it('worker 2 DONE 1 rework → done=2, passRate=0.5, avg minutes từ tin đầu nhắc code → DONE', async () => {
    const room = 'prof-room-1'
    // HOI-80: tin đầu nhắc code (claim captain) → DONE 30 phút sau, chấp nhận.
    await seedMsg(room, 'captain', 'captain', '🎟 AUTONOMY claim HOI-80 — việc A.', T0)
    await seedMsg(room, 'weaver', 'worker', 'DONE HOI-80 — việc A xong, test 3/3.', T0 + 30 * MIN)
    // HOI-81: DONE nhưng captain bắt redo (rework → trừ pass-rate).
    await seedMsg(room, 'captain', 'captain', '🎟 AUTONOMY claim HOI-81 — việc B.', T0 + 60 * MIN)
    await seedMsg(room, 'weaver', 'worker', 'DONE HOI-81 — việc B xong.', T0 + 90 * MIN)
    await seedMsg(
      room,
      'captain',
      'captain',
      '🔍 Review HOI-81 phát hiện deviation lớn — làm lại từ tip.',
      T0 + 100 * MIN
    )
    const p = await profileOf(room, 'weaver')
    expect(p.done).toBe(2)
    expect(p.passRate).toBe(0.5)
    expect(p.avgTicketMinutes).toBe(30)
    expect(p.violations.stuck).toBe(0)
  })

  it('violations: STUCK kv theo tên + tin worker nhắc commit + RECEIPT fallback', async () => {
    const room = 'prof-room-2'
    await seedMsg(room, 'smith', 'worker', 'DONE HOI-82 — xong, tôi đã commit luôn.', T0)
    await seedMsg(
      room,
      'system',
      'system',
      '⚠️ RECEIPT fallback smith @ term_x — orchestration từ chối.',
      T0 + MIN
    )
    await seedKv(`autonomy.watchdog.${room}.worker.smith.STUCK.${T0 + 2 * MIN}`)
    await seedKv(`autonomy.watchdog.${room}.worker.smith.STUCK.${T0 + 3 * MIN}`)
    // tên khác không được nhiễm: weaver-2 ≠ weaver, tin captain không tính self-commit
    await seedKv(`autonomy.watchdog.${room}.worker.weaver-2.STUCK.${T0}`)
    await seedMsg(room, 'captain', 'captain', 'Captain commit ngay khi thấy tin.', T0)
    const p = await profileOf(room, 'smith')
    expect(p.done).toBe(1)
    expect(p.violations.stuck).toBe(2)
    expect(p.violations.selfCommit).toBe(1)
    expect(p.violations.missedAck).toBe(1)
  })

  it('rework CHỈ đếm captain scold — tin worker khác/system nhắc code không trừ pass-rate', async () => {
    const room = 'prof-room-4'
    await seedMsg(room, 'captain', 'captain', '🎟 AUTONOMY claim HOI-83 — việc C.', T0)
    await seedMsg(room, 'weaver', 'worker', 'DONE HOI-83 — việc C xong.', T0 + 10 * MIN)
    // system watchdog + worker khác nhắc code + từ khoá scold — KHÔNG được tính rework
    await seedMsg(
      room,
      'system',
      'system',
      '⚠️ STUCK HOI-83 phát hiện lane im 45 phút.',
      T0 + 11 * MIN
    )
    await seedMsg(
      room,
      'smith',
      'worker',
      'Review HOI-83: tôi làm lại phần map, ổn.',
      T0 + 12 * MIN
    )
    const p = await profileOf(room, 'weaver')
    expect(p.done).toBe(1)
    expect(p.passRate).toBe(1)
  })

  it('worker chưa có dữ liệu → done=0, passRate/avg null (render —), không nổ', async () => {
    const p = await profileOf('prof-room-3', 'ghost')
    expect(p.done).toBe(0)
    expect(p.passRate).toBeNull()
    expect(p.avgTicketMinutes).toBeNull()
    expect(p.violations).toEqual({ stuck: 0, selfCommit: 0, missedAck: 0 })
  })
})
