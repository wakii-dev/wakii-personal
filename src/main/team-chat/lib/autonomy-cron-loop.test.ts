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

// CEO bật lại autonomy room orca (18/11: enabled:true, project/stateIds đủ)
// nhưng cron loop không decideTick room — room đang NGỦ từ disband cũ (kv
// cron.sleep.orca). Con đường wake duy nhất là bump respawn; settings bật lại
// không ai clear sleep → decideTick không bao giờ chạy. Fix: settings
// enabled:true cũng là con đường thức (throttle force 1 tick như bump).
describe('settings bật lại khi room đang ngủ → cron phải thức', () => {
  function sleepHarness({
    enabled,
    bumpAt = 0,
    decide
  }: {
    enabled: boolean
    bumpAt?: number
    decide: () => { action: string; ticket?: unknown }
  }) {
    let t = T0
    const sleepAt = T0 + 60_000 // disband cũ ghi mốc sleep
    let sleepCleared = false
    const posts: string[] = []
    let spawns = 0
    const loop = createAutonomyCronLoop({
      decideTick: decide,
      readSettings: async () => ({
        enabled,
        taskSource: enabled ? { projectId: 'p', stateIds: ['s'] } : {}
      }),
      readTickets: async () => [],
      getEmpty: async () => 0,
      setEmpty: async () => {},
      claimSpawn: async () => true,
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {
        spawns++
      },
      markBlocked: async () => {},
      postRoom: async (_r, text) => {
        posts.push(text)
      },
      clearCronState: async () => {},
      readSleepAt: async () => (sleepCleared ? 0 : sleepAt),
      markCronSleep: async () => {},
      clearSleep: async () => {
        sleepCleared = true
      },
      readRespawnBumpAt: async () => bumpAt,
      log: () => {},
      now: () => t,
      cronIntervalMs: 7 * 60_000
    })
    return {
      loop,
      posts,
      spawns: () => spawns,
      sleepCleared: () => sleepCleared,
      advance: (ms: number) => {
        t += ms
      }
    }
  }

  it('room ngủ + settings enabled:true (bump cũ hơn sleep) → thức, decide lại, clearSleep', async () => {
    const h = sleepHarness({
      enabled: true,
      bumpAt: T0, // bump cũ hơn mốc sleep — con đường bump không thức
      decide: () => ({ action: 'spawn', ticket: { id: 1, identifier: 'X-1', updated_at: 1 } })
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('spawn')
    expect(h.spawns()).toBe(1)
    expect(h.sleepCleared()).toBe(true)
    // tick kế: sleep đã clear → đi throttle 7' như room thường
    const out2 = await h.loop.cronTick('orca')
    expect(out2.action).toBe('throttled')
  })

  it('room ngủ + settings vẫn disabled → ngủ tiếp (không thức oan)', async () => {
    const h = sleepHarness({
      enabled: false,
      decide: () => ({ action: 'spawn', ticket: { id: 1, identifier: 'X-1', updated_at: 1 } })
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('sleep')
    expect(h.spawns()).toBe(0)
    expect(h.sleepCleared()).toBe(false)
  })
})

// Autonomy v2 SLICE 3 — DAG nạp tại caller: cronTick gọi readBlockedBy CHỈ khi
// có ticket queued, kết quả truyền thẳng decideTick (module decide thuần cấm
// network). Caller không có queued → không đụng GraphQL/CLI.
describe('Autonomy v2 SLICE 3 — readBlockedBy nạp tại cronTick', () => {
  function harnessWithBlockedBy(tickets: unknown[], decideSpy?: (args: unknown) => unknown) {
    let t = T0
    const reads: unknown[][] = []
    const loop = createAutonomyCronLoop({
      decideTick: decideSpy || (() => ({ action: 'idle', emptyCount: 0 })),
      readSettings: async () => ({ enabled: true, taskSource: { projectId: 'proj' } }),
      readTickets: async () => tickets,
      readBlockedBy: async (list: unknown[]) => {
        reads.push(list)
        return { 'tick-1': ['HOI-70'] }
      },
      getEmpty: async () => 0,
      setEmpty: async () => {},
      claimSpawn: async () => true,
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {},
      markBlocked: async () => {},
      postRoom: async () => {},
      clearCronState: async () => {},
      log: () => {},
      now: () => t,
      cronIntervalMs: 7 * 60_000
    })
    return {
      loop,
      reads,
      advance: (ms: number) => {
        t += ms
      }
    }
  }

  const QUEUED = [{ id: 'tick-1', status: 'queued', attempts: 0, created_at: 1 }]

  it('có ticket queued → readBlockedBy gọi với tickets, decideTick nhận blockedBy', async () => {
    let received: unknown = null
    const h = harnessWithBlockedBy(QUEUED, (args) => {
      received = args
      return { action: 'idle', emptyCount: 0 }
    })
    await h.loop.cronTick('wakii')
    expect(h.reads).toHaveLength(1)
    expect((received as { blockedBy?: unknown }).blockedBy).toEqual({ 'tick-1': ['HOI-70'] })
  })

  it('không ticket queued (chỉ building) → KHÔNG gọi readBlockedBy', async () => {
    const h = harnessWithBlockedBy([
      { id: 'tick-2', status: 'building', attempts: 0, created_at: 1 }
    ])
    await h.loop.cronTick('wakii')
    expect(h.reads).toHaveLength(0)
  })

  it('readBlockedBy ném lỗi → cronTick KHÔNG chết, DAG rỗng lần này (22/11 stall)', async () => {
    const decided: string[] = []
    let t = T0
    const loop = createAutonomyCronLoop({
      decideTick: (args: unknown) => {
        decided.push(JSON.stringify((args as { blockedBy?: unknown }).blockedBy))
        return {
          action: 'spawn',
          ticket: { id: 'tick-1', status: 'queued', attempts: 0, created_at: 1 },
          emptyCount: 0
        }
      },
      readSettings: async () => ({ enabled: true, taskSource: { projectId: 'proj' } }),
      readTickets: async () => [
        { id: 'tick-1', identifier: 'HOI-76', status: 'queued', attempts: 0, created_at: 1 }
      ],
      readBlockedBy: async () => {
        throw new Error('linear graphql nổ')
      },
      getEmpty: async () => 0,
      setEmpty: async () => {},
      claimSpawn: async () => true,
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {},
      markBlocked: async () => {},
      postRoom: async () => {},
      now: () => (t += 5000)
    })
    // 2 tick liên tiếp (cách nhau > 7' hết throttle): reader nổ cả 2 lần —
    // loop phải sống, decideTick vẫn chạy DAG rỗng
    await loop.cronTick('wakii')
    t += 8 * 60_000
    await loop.cronTick('wakii')
    expect(decided).toHaveLength(2)
    expect(decided.every((d) => d === '{}')).toBe(true)
  })
})

// BO-003 — authorize seam (plan §16.3 authorize → intent → claim → run):
// verdict TRƯỚC claimSpawn; deny → KHÔNG claim/spawn (ticket giữ eligibility,
// không markBlocked); claim thắng → markIntentClaimed đúng intentId; seam throw
// → coi busy (loop sống); seam undefined → hành vi cũ byte-identical.
describe('BO-003 authorize seam', () => {
  type Verdict = { allow: boolean; reason: string; intentId: string | null }

  function seamHarness(opts: {
    authorize?: (room: string, ticket: unknown) => Promise<Verdict>
    claimWins?: boolean
    markClaimed?: (intentId: string) => Promise<void>
  }) {
    let t = T0
    let claims = 0
    let spawns = 0
    let blocked = 0
    const marks: string[] = []
    const posts: string[] = []
    const authCalls: unknown[][] = []
    const loop = createAutonomyCronLoop({
      decideTick: () => ({
        action: 'spawn',
        ticket: { id: 1, identifier: 'X-1', updated_at: 1 },
        emptyCount: 0
      }),
      readSettings: async () => ({ enabled: true, taskSource: { projectId: 'p' } }),
      readTickets: async () => [{ id: 1, identifier: 'X-1', status: 'queued', attempts: 0 }],
      getEmpty: async () => 0,
      setEmpty: async () => {},
      claimSpawn: async () => {
        claims++
        return opts.claimWins !== false
      },
      readInFlight: async () => null,
      markInFlight: async () => {},
      runCaptain: async () => {
        spawns++
      },
      markBlocked: async () => {
        blocked++
      },
      postRoom: async (_room, text) => {
        posts.push(text)
      },
      clearCronState: async () => {},
      authorizeDispatch: opts.authorize
        ? async (room: string, ticket: unknown) => {
            authCalls.push([room, ticket])
            const fn = opts.authorize as (r: string, tk: unknown) => Promise<Verdict>
            return fn(room, ticket)
          }
        : undefined,
      markIntentClaimed: opts.markClaimed
        ? async (intentId: string) => {
            marks.push(intentId)
            const fn = opts.markClaimed as (id: string) => Promise<void>
            return fn(intentId)
          }
        : undefined,
      log: () => {},
      now: () => t,
      cronIntervalMs: 7 * 60_000
    })
    return {
      loop,
      posts,
      marks,
      authCalls,
      claims: () => claims,
      spawns: () => spawns,
      blocked: () => blocked,
      advance: (ms: number) => {
        t += ms
      }
    }
  }

  it('deny → action denied, KHÔNG claimSpawn/runCaptain, post 1 tin deny', async () => {
    const h = seamHarness({
      authorize: async () => ({ allow: false, reason: 'BO-002 blocker active', intentId: 'i1' }),
      markClaimed: async () => {}
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('denied')
    expect((out as { reason?: string }).reason).toBe('BO-002 blocker active')
    expect(h.claims()).toBe(0)
    expect(h.spawns()).toBe(0)
    expect(h.blocked()).toBe(0)
    expect(h.marks).toHaveLength(0)
    expect(h.posts.filter((p) => p.includes('Dispatch deny'))).toHaveLength(1)
    // Ticket KHÔNG bị đánh mất eligibility (chưa blocked, chưa claim) — tick
    // kế thử authorize lại.
    h.advance(7 * 60_000 + 1000)
    const out2 = await h.loop.cronTick('orca')
    expect(out2.action).toBe('denied')
  })

  it('allow + claim win → markIntentClaimed 1 lần đúng intentId, runCaptain chạy', async () => {
    const h = seamHarness({
      authorize: async () => ({ allow: true, reason: 'ok', intentId: 'intent-42' }),
      markClaimed: async () => {}
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('spawn')
    expect(h.marks).toEqual(['intent-42'])
    expect(h.claims()).toBe(1)
    expect(h.spawns()).toBe(1)
  })

  it('allow + claim lost → busy claim-lost, KHÔNG mark KHÔNG runCaptain', async () => {
    const h = seamHarness({
      authorize: async () => ({ allow: true, reason: 'ok', intentId: 'intent-7' }),
      claimWins: false,
      markClaimed: async () => {}
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('busy')
    expect((out as { reason?: string }).reason).toBe('claim-lost')
    expect(h.marks).toHaveLength(0)
    expect(h.spawns()).toBe(0)
  })

  it('authorize throw → busy authorize-fail (loop sống, không spawn)', async () => {
    const h = seamHarness({
      authorize: async () => {
        throw new Error('seam nổ')
      },
      markClaimed: async () => {}
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('busy')
    expect((out as { reason?: string }).reason).toBe('authorize-fail')
    expect(h.claims()).toBe(0)
    expect(h.spawns()).toBe(0)
    // Loop sống: tick kế seam khoẻ lại → spawn bình thường.
    h.advance(7 * 60_000 + 1000)
    const h2 = seamHarness({
      authorize: async () => ({ allow: true, reason: 'ok', intentId: 'i9' }),
      markClaimed: async () => {}
    })
    const out2 = await h2.loop.cronTick('orca')
    expect(out2.action).toBe('spawn')
  })

  it('seam undefined (host cũ) → hành vi cũ: spawn, không mark intent', async () => {
    const h = seamHarness({})
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('spawn')
    expect(h.authCalls).toHaveLength(0)
    expect(h.marks).toHaveLength(0)
    expect(h.spawns()).toBe(1)
  })

  it('markIntentClaimed throw sau claim thắng → KHÔNG chết tick, vẫn spawn (best-effort)', async () => {
    const h = seamHarness({
      authorize: async () => ({ allow: true, reason: 'ok', intentId: 'i-mồ-côi' }),
      markClaimed: async () => {
        throw new Error('DB lock')
      }
    })
    const out = await h.loop.cronTick('orca')
    expect(out.action).toBe('spawn')
    expect(h.spawns()).toBe(1)
  })
})
