// Spam '🛑 settings tắt' 18/11 — dedupe bền tin off/disband: kv
// team.chat.autonomy.cron.announced.<room> = {kind, at}. Chỉ post khi đổi kind
// hoặc quá announceTtlMs (1h); clear khi settings bật lại. Bằng chứng spam:
// 21 tin room wakii gap đều ~420s ≈ cronIntervalMs — throttle in-memory chỉ
// chẹn trong 7', 'off' không có state nào ngăn re-post. Module thuần DI — mock
// toàn bộ seams.
import { describe, expect, it } from 'vitest'
import { createAutonomyCronLoop } from './autonomy-cron-loop.mjs'
import { decideTick } from './autonomy-cron-decide.mjs'

const T0 = 1_700_000_000_000

function makeHarness({
  enabled = false,
  announce = null as { kind: string; at: number } | null
} = {}) {
  let t = T0
  let enabledNow = enabled
  let announceStore = announce
  const calls = {
    posts: [] as string[],
    writes: [] as { kind: string; at: number }[],
    cleared: 0,
    clearedCronState: 0
  }
  const loop = createAutonomyCronLoop({
    decideTick,
    readSettings: async () => ({
      enabled: enabledNow,
      taskSource: enabledNow ? { projectId: 'proj', stateIds: ['s1'] } : {}
    }),
    readTickets: async () => [],
    getEmpty: async () => 0,
    setEmpty: async () => {},
    claimSpawn: async () => true,
    readInFlight: async () => null,
    markInFlight: async () => {},
    runCaptain: async () => {},
    markBlocked: async () => {},
    postRoom: async (_room, text) => {
      calls.posts.push(text)
    },
    clearCronState: async () => {
      calls.clearedCronState++
    },
    readAnnounce: async () => announceStore,
    writeAnnounce: async (_room, entry) => {
      announceStore = entry
      calls.writes.push(entry)
    },
    clearAnnounce: async () => {
      announceStore = null
      calls.cleared++
    },
    log: () => {},
    now: () => t,
    cronIntervalMs: 7 * 60_000
  })
  return {
    loop,
    calls,
    setEnabled: (v: boolean) => {
      enabledNow = v
    },
    advance: (ms: number) => {
      t += ms
    },
    get announceStore() {
      return announceStore
    }
  }
}

describe('dedupe bền tin off — chỉ 1 🛑 per off-episode', () => {
  it('settings off lần 1 → post 🛑 + ghi announce {kind:off}', async () => {
    const h = makeHarness({ enabled: false })
    const out = await h.loop.cronTick('wakii')
    expect(out.action).toBe('off')
    expect(h.calls.posts.filter((p) => p.includes('🛑'))).toHaveLength(1)
    expect(h.announceStore).toEqual({ kind: 'off', at: T0 })
  })

  it(
    '7' + "' sau decide off lần nữa → KHÔNG post lại (announce còn tươi), clearCronState vẫn chạy",
    async () => {
      const h = makeHarness({ enabled: false })
      await h.loop.cronTick('wakii')
      h.advance(7 * 60_000 + 1000)
      const out = await h.loop.cronTick('wakii')
      expect(out.action).toBe('off')
      expect(h.calls.posts.filter((p) => p.includes('🛑'))).toHaveLength(1)
      expect(h.calls.clearedCronState).toBe(2)
    }
  )

  it('quá 1 giờ off → post lại đúng 1 lần (TTL hết)', async () => {
    const h = makeHarness({ enabled: false })
    await h.loop.cronTick('wakii')
    h.advance(60 * 60_000 + 1000)
    await h.loop.cronTick('wakii')
    expect(h.calls.posts.filter((p) => p.includes('🛑'))).toHaveLength(2)
  })

  it('settings bật lại (idle) → clearAnnounce; tắt lại → post 🛑 mới', async () => {
    const h = makeHarness({ enabled: true })
    await h.loop.cronTick('wakii') // idle — enabled path
    expect(h.calls.cleared).toBe(1)
    h.setEnabled(false)
    h.advance(7 * 60_000 + 1000)
    const out = await h.loop.cronTick('wakii')
    expect(out.action).toBe('off')
    expect(h.calls.posts.filter((p) => p.includes('🛑'))).toHaveLength(1)
  })

  it('disband cũng dedupe cùng cơ chế (kind disband; thức lại bằng bump vẫn chẹn)', async () => {
    let t = T0
    let empty = 2
    let announceStore: { kind: string; at: number } | null = null
    let bumpAt = 0
    const posts: string[] = []
    const loop = createAutonomyCronLoop({
      decideTick,
      readSettings: async () => ({
        enabled: true,
        taskSource: { projectId: 'p', stateIds: ['s'] }
      }),
      readTickets: async () => [],
      getEmpty: async () => empty,
      setEmpty: async (_r, n) => {
        empty = n
      },
      claimSpawn: async () => true,
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {},
      markBlocked: async () => {},
      postRoom: async (_r, text) => {
        posts.push(text)
      },
      clearCronState: async () => {
        // no-op như wiring thật: pattern LIKE 'cron.<room>.%' không khớp key
        // 'cron.empty.<room>' → empty không bị reset → disband decide lại
      },
      readAnnounce: async () => announceStore,
      writeAnnounce: async (_r, entry) => {
        announceStore = entry
      },
      clearAnnounce: async () => {
        announceStore = null
      },
      readSleepAt: async () => 0,
      markCronSleep: async () => {},
      clearSleep: async () => {},
      readRespawnBumpAt: async () => bumpAt,
      log: () => {},
      now: () => t,
      cronIntervalMs: 7 * 60_000
    })
    // disband lần 1 → post 🏖 + announce {kind: disband}
    const out = await loop.cronTick('wakii')
    expect(out.action).toBe('disband')
    expect(posts.filter((p) => p.includes('🏖'))).toHaveLength(1)
    // CFA narrow var về null (chỉ closure ghi) — assert qua kiểu khai báo.
    const saved = announceStore as { kind: string; at: number } | null
    expect(saved?.kind).toBe('disband')
    // bump respawn đánh thức + 7' trôi qua → disband lần nữa (empty vẫn thấp —
    // clearCronState đã reset) → KHÔNG post 🏖 lần 2
    t += 7 * 60_000 + 1000
    bumpAt = t + 1
    const out2 = await loop.cronTick('wakii')
    expect(out2.action).toBe('disband')
    expect(posts.filter((p) => p.includes('🏖'))).toHaveLength(1)
  })
})

describe('seams chưa wire (host cũ) → không crash, hành vi cũ', () => {
  it('off không announce seams → vẫn post mỗi lần như trước', async () => {
    let t = T0
    const posts: string[] = []
    const loop = createAutonomyCronLoop({
      decideTick,
      readSettings: async () => ({ enabled: false }),
      readTickets: async () => [],
      getEmpty: async () => 0,
      setEmpty: async () => {},
      claimSpawn: async () => true,
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {},
      markBlocked: async () => {},
      postRoom: async (_r, text) => {
        posts.push(text)
      },
      clearCronState: async () => {},
      now: () => t
    })
    await loop.cronTick('wakii')
    t += 7 * 60_000 + 1000
    await loop.cronTick('wakii')
    expect(posts.filter((p) => p.includes('🛑'))).toHaveLength(2)
  })
})
