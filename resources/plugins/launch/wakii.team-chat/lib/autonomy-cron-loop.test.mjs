// HOI-57 seam 2 — cron ngủ sau disband (🏖 đủ 3 vòng trống): disband → markCronSleep
// ghi mốc; mọi activity vào room (ingest ticket / tin owner / appendLine) bump
// respawn kv; tick kế cronTick thấy bump mới hơn mốc sleep → thức (bỏ throttle
// 7', xoá mốc sleep, decide như tick thật). 2 chiều test mô phỏng đủ. Module
// thuần DI — mock toàn bộ seams, không DB thật.
import { describe, expect, it } from 'vitest'
import { createAutonomyCronLoop } from './autonomy-cron-loop.mjs'
import { decideTick } from './autonomy-cron-decide.mjs'

const T0 = 1_700_000_000_000

function makeHarness({
  enabled = true,
  tickets = [],     // tickets active nhìn thấy mỗi readTickets
  emptyStart = 0,   // emptyCount ban đầu
  maxEmpty = 3,
} = {}) {
  let t = T0
  let empty = emptyStart
  let sleepAt = 0      // mốc sleep (markCronSleep ghi)
  let bumpAt = 0       // mốc bump respawn (activity vào room)
  const calls = { readTickets: 0, sleeps: [], clearedSleep: 0, posts: [], spawn: [] }
  const loop = createAutonomyCronLoop({
    decideTick,
    readSettings: async () => ({ enabled, taskSource: { projectId: 'proj', stateIds: ['s1'] } }),
    readTickets: async () => { calls.readTickets++; return tickets },
    getEmpty: async () => empty,
    setEmpty: async (_room, n) => { empty = n },
    claimSpawn: async () => true,
    readInFlight: async () => null,
    markInFlight: async () => {},
    runCaptain: async (_room, ticket) => { calls.spawn.push(ticket.id) },
    markBlocked: async () => {},
    postRoom: async (_room, text) => { calls.posts.push(text) },
    clearCronState: async () => { empty = 0 },
    readSleepAt: async () => sleepAt,
    markCronSleep: async (_room, at) => { calls.sleeps.push(at); sleepAt = at },
    clearSleep: async () => { calls.clearedSleep++; sleepAt = 0 },
    readRespawnBumpAt: async () => bumpAt,
    log: () => {},
    now: () => t,
    cronIntervalMs: 7 * 60_000,
    maxEmpty,
  })
  return {
    loop, calls,
    bump: () => { bumpAt = t + 1 }, // bump mới hơn mọi mốc sleep hiện tại
    advance: (ms) => { t += ms },
  }
}

describe('HOI-57 seam 2 — chiều 1: disband → cron ngủ (mốc sleep)', () => {
  it('đủ 3 vòng trống → disband, post 🏖, markCronSleep ghi mốc', async () => {
    const h = makeHarness({ emptyStart: 2 })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('disband')
    expect(h.calls.posts.some((p) => p.includes('🏖'))).toBe(true)
    expect(h.calls.sleeps).toHaveLength(1)
  })

  it('ngủ + không bump → tick kế trả sleep, KHÔNG đọc tickets (không fetch)', async () => {
    const h = makeHarness({ emptyStart: 2 })
    await h.loop.cronTick('orca')
    const before = h.calls.readTickets
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('sleep')
    expect(h.calls.readTickets).toBe(before)
  })

  it('idle thường (chưa đủ vòng trống) → KHÔNG ghi mốc sleep', async () => {
    const h = makeHarness({ emptyStart: 0 })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('idle')
    expect(h.calls.sleeps).toHaveLength(0)
  })
})

describe('HOI-57 seam 2 — chiều 2: bump respawn → tick kế cron thức + fetch lại', () => {
  it('vừa tick xong (trong throttle 7\') không bump → throttled như cũ', async () => {
    const h = makeHarness({ tickets: [] })
    await h.loop.cronTick('orca')
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('throttled')
    expect(h.calls.readTickets).toBe(1)
  })

  it('disband → bump → tick NGAY: xoá mốc sleep + decide lại (readTickets chạy)', async () => {
    const h = makeHarness({ emptyStart: 2 })
    await h.loop.cronTick('orca') // disband + ngủ
    h.bump()
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('idle') // KHÔNG 'sleep'/'throttled' — cron sống lại
    expect(h.calls.clearedSleep).toBe(1)
    expect(h.calls.readTickets).toBeGreaterThanOrEqual(1)
  })

  it('ticket eligible xuất hiện sau disband → bump thức cron, tick decide spawn thật', async () => {
    // Pha 1: disband khi room trống (tickets rỗng) — cron ngủ.
    const h1 = makeHarness({ tickets: [], emptyStart: 2 })
    expect((await h1.loop.cronTick('orca')).action).toBe('disband')
    // Pha 2: ticket mới ingest + bump — harness thứ 2 chứng minh decide spawn.
    const h2 = makeHarness({
      tickets: [{ id: 'tk2', status: 'queued', attempts: 0, updated_at: T0, identifier: 'HOI-57B', created_at: T0 }],
    })
    const out2 = await h2.loop.cronTick('orca')
    expect(out2.action).toBe('spawn')
    expect(h2.calls.spawn).toEqual(['tk2'])
  })

  it('bump nhiều lần giữa 2 tick → chỉ thức đúng 1 lần (xoá mốc trước khi chạy)', async () => {
    const h = makeHarness({ emptyStart: 2 })
    await h.loop.cronTick('orca') // disband + ngủ
    h.bump(); h.bump()
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('idle')
    expect(h.calls.clearedSleep).toBe(1)
    // tick kế — không còn ngủ, throttle chặn bình thường
    const out2 = await h.loop.cronTick('orca')
    expect(out2.action).toBe('throttled')
  })
})

describe('HOI-57 seam 2 — seams chưa wire (host cũ) → không crash', () => {
  it('sleep seams default no-op → disband + throttle vẫn chạy như cũ', async () => {
    let t = T0
    let empty = 2
    const posts = []
    const loop = createAutonomyCronLoop({
      decideTick,
      readSettings: async () => ({ enabled: true, taskSource: { projectId: 'p', stateIds: ['s'] } }),
      readTickets: async () => [],
      getEmpty: async () => empty,
      setEmpty: async (_r, n) => { empty = n },
      claimSpawn: async () => true,
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {},
      markBlocked: async () => {},
      postRoom: async (_r, text) => { posts.push(text) },
      clearCronState: async () => { empty = 0 },
      now: () => t,
    })
    const out = await loop.cronTick('orca')
    expect(out.action).toBe('disband')
    expect(posts.some((p) => p.includes('🏖'))).toBe(true)
    const out2 = await loop.cronTick('orca')
    expect(out2.action).toBe('throttled')
  })
})

// P1 review — tin system KHÔNG bump (chặn cycle disband→fetch→🔄→bump vô hạn).
import { shouldBumpRespawn } from './autonomy-cron-loop.mjs'

describe('HOI-57 seam 2 P1 — shouldBumpRespawn: tin system không đánh thức cron', () => {
  it('system → false; owner/captain/worker → true', () => {
    expect(shouldBumpRespawn({ channel: 'orca', role: 'system', text: '🔄 poll: fetched 0' })).toBe(false)
    expect(shouldBumpRespawn({ channel: 'orca', role: 'owner', text: 'làm HOI-58' })).toBe(true)
    expect(shouldBumpRespawn({ channel: 'orca', role: 'captain', text: 'ACK' })).toBe(true)
    expect(shouldBumpRespawn({ channel: 'orca', role: 'worker', text: 'DONE' })).toBe(true)
  })

  it('không channel / msg rỗng → false', () => {
    expect(shouldBumpRespawn({ role: 'owner' })).toBe(false)
    expect(shouldBumpRespawn(null)).toBe(false)
  })
})
